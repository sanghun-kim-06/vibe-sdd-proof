// vibe.config.json 로더 — 프로젝트 루트를 찾고 기본값과 합친다.
// 그 위에 개인 설정 vibe.config.local.json (git 에 안 올림) 의 workers · models 를 덮는다.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');

const PLUGIN_ROOT = path.resolve(__dirname, '..');

const DEFAULTS = {
  specsDir: 'specs',
  researchDir: 'docs/research',
  // 용어집 — spec 관문이 «새로 생긴 말» 을 대조하고, 확정된 말을 한 줄 더한다. 파일이 없으면 건너뛴다.
  glossary: 'docs/glossary.md',
  featuresDir: 'verify/features',
  drivesDir: 'verify/drives',
  evidenceDir: 'verify-out',
  testReports: {
    vitest: 'verify-out/sc-vitest.json',
    pytest: 'verify-out/sc-pytest.json',
  },
  unity: {
    enabled: null,
    evidenceDir: '{evidenceDir}/{runId}/unity',
  },
  playwright: {
    modulePaths: [],
    channel: '',
    locale: '',
  },
  worktree: {
    enabled: true,
    root: '../{repo}-{NNN}',
    branch: 'plan/{NNN}-{slug}',
    tweakBranch: 'fix/{NNN}-{slug}',
    base: 'origin/main',
    setup: '',
  },
  // 기능마다 따로 진행하기.
  // mode: worktree · shared-unity 는 Herdr 워커 (skills/vibe-feature/workers.md), session 은 앱의 새 세션 (session.md).
  // model은 Claude Code 워커 모델, codexModel은 Codex 워커 모델(생략하면 CLI 기본값).
  workers: {
    enabled: false,
    mode: 'worktree',
    model: 'sonnet',
  },
  server: {
    start: '',
    cwd: '.',
    healthz: '/healthz',
    portBase: 8100,
    forbiddenPorts: [],
    env: {},
    readyTimeoutSec: 60,
  },
  db: {
    name: '',
    create: '',
    migrate: '',
    seed: '',
  },
  // 역할별 모델.
  //   host claude-code : budget 프리셋 위에 judgment/build/run 을 덮어쓸 수 있다.
  //                      값 opus · sonnet · haiku · fable · inherit
  //   host cursor      : 프리셋 없음. /vibe-setup 이 이 세션에서 쓸 수 있는 모델 slug 를 감지해
  //                      available 에 적고, judgment/build/run 에 그중 하나를 적는다.
  //                      (GPT · Gemini · Composer 등 Cursor 가 주는 모델 모두). 값 inherit · auto 도 허용.
  //   host codex       : inherit 기본. 명시한 slug 는 available 에서 확인한다.
  models: {
    host: 'claude-code',
    budget: 'medium',
  },
  // run-proof 가 drive 전에 순서대로 돌리는 명령 (테스트 JSON 리포트 등).
  //   prepare · checks 에 {runId} {NNN} {slug} {port} {db} {worktree} {repo} 치환 (bootstrap 상태에서).
  //   env: 'server' 면 prepare · checks 가 server.env(치환된 값) · PORT 를 물려받는다 — 기능별 DB 로 테스트.
  //        비우면 지금 셸의 env 그대로 (server.env 에 다른 값이 섞여 있을 수 있어 기본은 끔).
  //   timeoutSec: prepare 명령 하나의 제한 시간 (넘으면 죽이고 실패로 친다).
  proof: {
    prepare: [],
    restartServer: true,
    env: '',
    timeoutSec: 900,
  },
  // 공통 검사 — 개발자가 관리하는 명령을 가리키기만 한다 (목록을 여기서 다시 만들지 않는다).
  //   "checks": "npm run verify"  또는  [{ "name": "lint", "run": "npm run lint", "cwd": "web", "timeoutSec": 600 }]
  //   baseline: base 에서도 실패하던 것은 «기존 실패» 로 표시만 하고 막지 않는다.
  checks: [],
  checksBaseline: true,
  // 검증 장치 잠그기 — 검사 명령이 부르는 프로젝트 스크립트처럼 함부로 바뀌면 안 되는 파일 (`/` 로 끝나면 폴더).
  lock: {
    paths: [],
  },
  // 사람 확인 관문. spec 관문은 항상 켜져 있고 끌 수 없다 (Spec Kit review-spec).
  gates: {
    plan: true,
  },
  stateDir: '',
};

const BUDGETS = {
  large: { judgment: 'opus', build: 'opus', run: 'sonnet' },
  medium: { judgment: 'opus', build: 'sonnet', run: 'haiku' },
  small: { judgment: 'sonnet', build: 'haiku', run: 'haiku' },
};
const ROLES = ['judgment', 'build', 'run'];
const HOSTS = ['claude-code', 'cursor', 'codex'];
const CLAUDE_VALUES = new Set(['opus', 'sonnet', 'haiku', 'fable', 'inherit']);
const ALIASES = new Set(['inherit', 'auto']);

/** { host, budget, judgment, build, run } — 알 수 없는 값은 에러 */
function resolveModels(cfg) {
  const m = cfg.models || {};
  const host = m.host || 'claude-code';
  if (!HOSTS.includes(host)) throw new Error(`models.host 이상값: ${host} (${HOSTS.join('|')})`);
  const budget = m.budget || 'medium';
  if (!BUDGETS[budget]) throw new Error(`models.budget 이상값: ${budget} (large|medium|small)`);

  if (host === 'claude-code') {
    const out = { host, budget, ...BUDGETS[budget] };
    for (const role of ROLES) {
      if (m[role] === undefined) continue;
      if (!CLAUDE_VALUES.has(m[role])) throw new Error(`models.${role} 이상값: ${m[role]} (${[...CLAUDE_VALUES].join('|')})`);
      out[role] = m[role];
    }
    return out;
  }

  // Cursor와 Codex에서 정하지 않은 역할은 현재 세션 모델을 상속한다.
  const available = Array.isArray(m.available) ? m.available : [];
  const out = { host, budget };
  for (const role of ROLES) {
    const v = m[role] === undefined ? 'inherit' : m[role];
    if (typeof v !== 'string' || !v.trim()) throw new Error(`models.${role} 이 비었다`);
    const isAlias = host === 'codex' ? v === 'inherit' : ALIASES.has(v);
    if (!isAlias && (host === 'codex' || available.length) && !available.includes(v)) {
      const setup = host === 'codex' ? '$vibe-sdd-proof:vibe-setup' : '/vibe-setup';
      throw new Error(`models.${role}=${v} 가 확인된 모델(models.available)에 없다 — ${setup} 다시`);
    }
    out[role] = v;
  }
  return out;
}

function isObj(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

function merge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = isObj(v) && isObj(base[k]) ? merge(base[k], v) : v;
  }
  return out;
}

function gitRoot(cwd) {
  try {
    return execSync('git rev-parse --show-toplevel', { cwd, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString().trim();
  } catch {
    return null;
  }
}

/** linked worktree 면 원본 저장소 루트 */
function mainRepoRoot(cwd) {
  try {
    const common = execSync('git rev-parse --path-format=absolute --git-common-dir', { cwd, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString().trim();
    return path.dirname(common);
  } catch {
    return null;
  }
}

/** vibe.config.json 이 있는 가장 가까운 상위 폴더, 없으면 git 루트, 없으면 cwd. */
function findProjectRoot(start = process.cwd()) {
  if (process.env.VIBE_PROJECT_ROOT) return path.resolve(process.env.VIBE_PROJECT_ROOT);
  let dir = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(dir, 'vibe.config.json'))) return dir;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return gitRoot(start) || path.resolve(start);
}

function isUnityProject(root) {
  return ['Assets', 'Packages/manifest.json', 'ProjectSettings/ProjectVersion.txt']
    .every((file) => fs.existsSync(path.join(root, file)));
}

function resolveWorkers(root, host, saved = {}) {
  const useSharedMode = host === 'codex' && isUnityProject(root) && saved.enabled !== true;
  // Keep existing worktree opt-ins that predate the mode setting.
  const mode = saved.mode ?? (useSharedMode ? 'shared-unity' : 'worktree');
  return { ...DEFAULTS.workers, ...saved, mode };
}

// 개인 설정으로 바꿀 수 있는 칸. 증명 판정 · 검사 · 경로는 사람마다 달라지면 안 되므로 막는다.
const LOCAL_KEYS = ['workers', 'models'];
const LOCAL_FILE = 'vibe.config.local.json';

/** 개인 설정 파일 경로, 없으면 null. git 이 새 worktree 로 옮기지 않으므로 없으면 원본 저장소의 같은 위치를 본다. */
function findLocalFile(root) {
  const own = path.join(root, LOCAL_FILE);
  if (fs.existsSync(own)) return own;
  const top = gitRoot(root);
  const main = mainRepoRoot(root);
  if (!top || !main) return null;
  // realpath: git 은 링크를 푼 경로를 준다
  const file = path.join(main, path.relative(fs.realpathSync.native(top), fs.realpathSync.native(root)), LOCAL_FILE);
  return fs.existsSync(file) ? file : null;
}

function readLocal(file) {
  let local;
  try {
    local = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new Error(`${file} 을 JSON 으로 읽지 못했다: ${e.message}`);
  }
  if (!isObj(local)) throw new Error(`${file} 은 JSON 객체여야 한다`);
  for (const [key, value] of Object.entries(local)) {
    if (!LOCAL_KEYS.includes(key)) throw new Error(`${file}: ${key} 는 개인 설정으로 바꿀 수 없다 (${LOCAL_KEYS.join(' · ')} 만) — 공유 vibe.config.json 에 적는다`);
    if (!isObj(value)) throw new Error(`${file}: ${key} 는 객체여야 한다`);
  }
  return local;
}

/** 공유 설정 위에 개인 설정을 덮는다 */
function applyLocal(shared, local) {
  const host = shared.models?.host || DEFAULTS.models.host;
  // 호스트가 다르면 공유 쪽 역할 모델 이름은 쓸 수 없다 — models 를 통째로 바꾼다
  const base = local.models?.host && local.models.host !== host ? { ...shared, models: {} } : shared;
  return merge(base, local);
}

function loadConfig(start) {
  const root = findProjectRoot(start);
  const file = path.join(root, 'vibe.config.json');
  let user = {};
  if (fs.existsSync(file)) {
    user = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const localFile = findLocalFile(root);
  if (localFile) user = applyLocal(user, readLocal(localFile));
  const cfg = merge(DEFAULTS, user);
  cfg.workers = resolveWorkers(root, cfg.models.host, user.workers);
  cfg.root = root;
  cfg.configFile = fs.existsSync(file) ? file : null;
  cfg.localFile = localFile;
  // 기능 worktree 안에서 불려도 원본 저장소를 가리킨다 (worktree 경로 · 상태 폴더 기준)
  cfg.mainRoot = mainRepoRoot(root) || root;
  cfg.repo = path.basename(cfg.mainRoot);
  if (!cfg.stateDir) cfg.stateDir = path.join(os.tmpdir(), 'vibe-sdd-proof', cfg.repo);
  cfg.abs = (rel) => path.resolve(root, rel);
  return cfg;
}

/** {NNN} {slug} {port} {db} {worktree} {repo} 치환 */
function fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}

module.exports = { DEFAULTS, merge, BUDGETS, ROLES, HOSTS, PLUGIN_ROOT, loadConfig, findProjectRoot, isUnityProject, fill, resolveModels, resolveWorkers, findLocalFile, readLocal, applyLocal };
