// vibe.config.json 로더 — 프로젝트 루트를 찾고 기본값과 합친다.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');

const PLUGIN_ROOT = path.resolve(__dirname, '..');

const DEFAULTS = {
  specsDir: 'specs',
  featuresDir: 'verify/features',
  drivesDir: 'verify/drives',
  evidenceDir: 'verify-out',
  testReports: {
    vitest: 'verify-out/sc-vitest.json',
    pytest: 'verify-out/sc-pytest.json',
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
    base: 'origin/main',
    setup: '',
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
  stateDir: '',
};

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

function loadConfig(start) {
  const root = findProjectRoot(start);
  const file = path.join(root, 'vibe.config.json');
  let user = {};
  if (fs.existsSync(file)) {
    user = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const cfg = merge(DEFAULTS, user);
  cfg.root = root;
  cfg.configFile = fs.existsSync(file) ? file : null;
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

module.exports = { DEFAULTS, PLUGIN_ROOT, loadConfig, findProjectRoot, fill };
