#!/usr/bin/env node
// 기능 번호별 격리 환경: worktree · DB · 전용 포트 · 서버.
//
//   node scripts/bootstrap.cjs next                  (다음 기능 번호 NNN)
//   node scripts/bootstrap.cjs launch  --number 10 --slug my-feature [--no-worktree]
//   node scripts/bootstrap.cjs restart --number 10   (코드 바뀐 뒤 서버만 다시)
//   node scripts/bootstrap.cjs status  --number 10
//   node scripts/bootstrap.cjs doctor  --number 10
//   node scripts/bootstrap.cjs cleanup --number 10
//
// 무엇을 할지는 vibe.config.json 이 정한다. 비어 있는 단계는 건너뛴다.
//   worktree.root/branch/base/setup · db.create/migrate/seed · server.start/cwd/healthz/env
// 명령 안 치환자: {NNN} {slug} {port} {db} {worktree} {repo}
// 상태: <stateDir>/<NNN>.json  (stdout 마지막 줄에 JSON)
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn, spawnSync, execSync } = require('child_process');
const { loadConfig, fill } = require('../lib/config.cjs');

const [cmd, ...rest] = process.argv.slice(2);
function arg(name, fallback) {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 && rest[i + 1] ? rest[i + 1] : fallback;
}

const cfg = loadConfig();

/** 이미 쓰인 번호를 모두 피한 다음 번호: specs 폴더 · 브랜치 · worktree · 진행 중 상태 */
function nextNumber() {
  const used = new Set();
  const take = (s) => {
    const m = String(s).match(/(?:^|[/\\-])(\d{3})(?=-|\.json$|$)/);
    if (m) used.add(parseInt(m[1], 10));
  };
  const specs = path.join(cfg.mainRoot, cfg.specsDir);
  if (fs.existsSync(specs)) fs.readdirSync(specs).forEach(take);
  const git = (args) => {
    const r = spawnSync('git', args, { cwd: cfg.mainRoot, encoding: 'utf8' });
    return r.status === 0 ? r.stdout.split('\n') : [];
  };
  git(['for-each-ref', '--format=%(refname:short)', 'refs/heads', 'refs/remotes']).forEach(take);
  git(['worktree', 'list', '--porcelain']).filter((l) => l.startsWith('worktree ')).forEach((l) => take(l.slice(9)));
  if (fs.existsSync(cfg.stateDir)) fs.readdirSync(cfg.stateDir).forEach(take);
  used.delete(999); // setup 점검용
  return (used.size ? Math.max(...used) : 0) + 1;
}

if (cmd === 'next') {
  console.log(String(nextNumber()).padStart(3, '0'));
  process.exit(0);
}

const number = parseInt(arg('number', ''), 10);
if (!['launch', 'restart', 'status', 'doctor', 'cleanup'].includes(cmd) || Number.isNaN(number)) {
  console.error('사용: node scripts/bootstrap.cjs next | <launch|restart|status|doctor|cleanup> --number N [--slug name]');
  process.exit(2);
}
const NNN = String(number).padStart(3, '0');
const stateFile = path.join(cfg.stateDir, `${NNN}.json`);

const readState = () => (fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : null);
function saveState(s) {
  fs.mkdirSync(cfg.stateDir, { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(s, null, 2), 'utf8');
}

function sh(command, cwd, env) {
  console.log(`$ ${command}`);
  const r = spawnSync(command, { cwd, env, shell: true, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`실패 (exit ${r.status}): ${command}`);
}

function portFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port, '127.0.0.1');
  });
}

async function findPort(start) {
  const forbidden = new Set(cfg.server.forbiddenPorts || []);
  for (let p = start, i = 0; i < 100; i++, p++) {
    if (!forbidden.has(p) && (await portFree(p))) return p;
  }
  throw new Error(`자유 포트 없음 (시작 ${start})`);
}

function ensureWorktree(vars) {
  if (!cfg.worktree.enabled || rest.includes('--no-worktree')) return cfg.root;
  const wt = path.resolve(cfg.mainRoot, fill(cfg.worktree.root, vars));
  if (fs.existsSync(wt)) {
    const dirty = execSync('git status --porcelain', { cwd: wt }).toString().trim();
    if (dirty) throw new Error(`이미 있는 worktree 가 dirty: ${wt} — 정리하거나 다른 번호`);
    console.log(`worktree 재사용: ${wt}`);
    return wt;
  }
  const branch = fill(cfg.worktree.branch, vars);
  const remote = cfg.worktree.base.split('/')[0];
  spawnSync('git', ['fetch', remote], { cwd: cfg.mainRoot, stdio: 'inherit' });
  const r = spawnSync('git', ['worktree', 'add', wt, '-b', branch, cfg.worktree.base], { cwd: cfg.mainRoot, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('git worktree add 실패');
  // 새 worktree 엔 node_modules 같은 무시 파일이 없다 → 설치 명령
  if (cfg.worktree.setup) sh(fill(cfg.worktree.setup, vars), wt, process.env);
  return wt;
}

async function waitHealthy(base) {
  const url = base + cfg.server.healthz;
  const until = Date.now() + cfg.server.readyTimeoutSec * 1000;
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).ok) return true;
    } catch {
      /* not yet */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function killTree(pid) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
  else {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      /* gone */
    }
  }
}

async function launch() {
  if (readState()) throw new Error(`상태 파일이 이미 있다: ${stateFile} — 먼저 cleanup --number ${number}`);
  const slug = arg('slug', 'feature');
  const vars = { NNN, slug, repo: cfg.repo };
  vars.worktree = ensureWorktree(vars);
  vars.port = await findPort(cfg.server.portBase + number);
  vars.db = cfg.db.name ? fill(cfg.db.name, vars) : '';
  const base = `http://127.0.0.1:${vars.port}`;

  for (const step of ['create', 'migrate', 'seed']) {
    if (cfg.db[step]) sh(fill(cfg.db[step], vars), vars.worktree, serverEnv(vars));
  }

  const state = { number: NNN, slug, worktree: vars.worktree, port: vars.port, base, db: vars.db || null, pid: null, at: new Date().toISOString() };
  await startServer(state);
  console.log(JSON.stringify(state));
}

function varsOf(s) {
  return { NNN, slug: s.slug, repo: cfg.repo, worktree: s.worktree, port: s.port, db: s.db || '' };
}

function serverEnv(vars) {
  const env = { ...process.env, PORT: String(vars.port) };
  for (const [k, v] of Object.entries(cfg.server.env || {})) env[k] = fill(v, vars);
  return env;
}

async function startServer(state) {
  if (!cfg.server.start) {
    saveState(state);
    console.log('server.start 비어 있음 — 서버 없이 진행');
    return;
  }
  const vars = varsOf(state);
  fs.mkdirSync(cfg.stateDir, { recursive: true });
  const log = fs.openSync(path.join(cfg.stateDir, `${NNN}-server.log`), 'a');
  const child = spawn(fill(cfg.server.start, vars), {
    cwd: path.resolve(state.worktree, cfg.server.cwd),
    env: serverEnv(vars),
    shell: true,
    detached: true,
    stdio: ['ignore', log, log],
    windowsHide: true,
  });
  child.unref();
  state.pid = child.pid;
  saveState(state);
  console.log(`서버 기동 pid ${child.pid} → ${state.base}`);
  if (!(await waitHealthy(state.base))) throw new Error(`healthz 응답 없음: ${state.base}${cfg.server.healthz} (로그 ${cfg.stateDir}/${NNN}-server.log)`);
}

/** 코드가 바뀐 뒤 같은 포트로 서버만 다시 띄운다 */
async function restart() {
  const s = readState();
  if (!s) throw new Error(`상태 없음 ${stateFile} — 먼저 launch`);
  if (s.pid) {
    killTree(s.pid);
    for (let i = 0; i < 20 && !(await portFree(s.port)); i++) await new Promise((r) => setTimeout(r, 250));
  }
  await startServer(s);
  console.log(JSON.stringify(s));
}

async function doctor() {
  const s = readState();
  if (!s) {
    console.log(`FAIL 상태 없음 ${stateFile}`);
    process.exit(1);
  }
  const fails = [];
  if (!fs.existsSync(s.worktree)) fails.push(`worktree 없음: ${s.worktree}`);
  if (s.pid) {
    if (!alive(s.pid)) fails.push(`서버 pid ${s.pid} 없음`);
    try {
      if (!(await fetch(s.base + cfg.server.healthz)).ok) fails.push('healthz 실패');
    } catch (e) {
      fails.push(`healthz: ${e.message}`);
    }
  }
  if (fails.length) {
    fails.forEach((f) => console.log(`FAIL ${f}`));
    process.exit(1);
  }
  console.log(`OK ${s.base} worktree=${s.worktree} db=${s.db || '—'}`);
}

function cleanup() {
  const s = readState();
  if (s && s.pid) {
    killTree(s.pid);
    console.log(`서버 중지 pid ${s.pid}`);
  }
  if (fs.existsSync(stateFile)) fs.rmSync(stateFile);
  console.log('상태 삭제. worktree · DB 는 남긴다 (머지 후 직접 정리)');
}

(async () => {
  if (cmd === 'launch') await launch();
  if (cmd === 'restart') await restart();
  if (cmd === 'doctor') await doctor();
  if (cmd === 'cleanup') cleanup();
  if (cmd === 'status') {
    const s = readState();
    if (!s) {
      console.log(`없음 ${stateFile}`);
      process.exit(1);
    }
    console.log(JSON.stringify(s, null, 2));
  }
})().catch((e) => {
  console.error(String(e.message || e));
  process.exit(1);
});
