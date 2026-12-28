#!/usr/bin/env node
// 공통 검사 — 린트 · 타입 · 전체 테스트 · 빌드처럼 개발자가 관리하는 명령을 그대로 돌린다.
//
//   node tools/run-checks.cjs [--no-baseline] [--out <checks.json>] [--json]
//
// 설정: vibe.config.json  "checks": "npm run verify"  또는  [{ name, run, cwd?, timeoutSec?, report? }]
//   report: 검사가 남기는 기계용 결과 (junit xml · pytest-json-report · vitest/jest json). 있으면 테스트 이름 단위로 비교.
//   run · cwd · report 에 {NNN} {port} {db} {slug} {worktree} {repo} 치환 (run-proof 에서 부를 때 bootstrap 상태로).
// base 기준 비교 (checksBaseline, 기본 켬):
//   지금 실패 + base 에서도 실패 → «기존 실패» — 표시만, 막지 않음 (이번 기능 책임 아님)
//   지금 실패 + base 에선 통과   → «새 실패» — 막음
//   base 가 환경 탓(명령 · 모듈 없음, 시간 초과)으로 실패 → 비교 불가 → «새 실패» 로 친다 (캐시 안 함)
//   report 가 양쪽에 있으면 base 에 없던 실패 테스트가 하나라도 있으면 «새 실패»
// base 결과는 base 커밋 · 검사 설정 · worktree.setup 마다 한 번만 돌리고 stateDir 에 남겨 다시 쓴다.
// exit 0 = 새 실패 없음, 1 = 새 실패 있음, 2 = 사용법 · 설정 오류
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadConfig, fill } = require('../lib/config.cjs');

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : null;
}

function normalize(checks) {
  if (!checks) return [];
  if (typeof checks === 'string') return [{ name: 'checks', run: checks }];
  if (!Array.isArray(checks)) throw new Error('checks 는 문자열 또는 배열이어야 한다');
  return checks.map((c, i) => (typeof c === 'string'
    ? { name: c.split(/\s+/).slice(-1)[0] || `check${i + 1}`, run: c }
    : { name: c.name || `check${i + 1}`, run: c.run, cwd: c.cwd, timeoutSec: c.timeoutSec, report: c.report }));
}

// 환경 탓 실패 (명령 · 모듈 없음, 시간 초과) — 코드 탓 실패와 섞어 비교하면 안 된다
const ENV_FAIL = /command not found|is not recognized as (an internal|the name)|No module named|ModuleNotFoundError|Cannot find module|ERR_MODULE_NOT_FOUND|ENOENT|not installed/i;
function envFailure(r) {
  if (r.ok) return false;
  if (r.exit === 'timeout' || r.exit === 127 || r.exit === 9009 || r.exit === null) return true;
  return ENV_FAIL.test(r.tail || '');
}

/** 기계용 결과에서 실패한 테스트 이름 — junit xml · pytest-json-report · vitest/jest json. 못 읽으면 null */
function failedTests(file) {
  if (!file || !fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, 'utf8');
  if (/^\s*</.test(text)) {
    const out = [];
    const re = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g;
    let m;
    while ((m = re.exec(text))) {
      if (!m[3] || !/<(failure|error)\b/.test(m[3])) continue;
      const at = (k) => ((m[1].match(new RegExp(`\\b${k}="([^"]*)"`)) || [])[1] || '');
      out.push([at('classname'), at('name')].filter(Boolean).join('::'));
    }
    return out;
  }
  let j;
  try {
    j = JSON.parse(text);
  } catch {
    return null;
  }
  if (Array.isArray(j.tests)) {
    return j.tests.filter((t) => t.outcome === 'failed' || t.outcome === 'error').map((t) => t.nodeid);
  }
  if (Array.isArray(j.testResults)) {
    const out = [];
    for (const f of j.testResults) {
      const rel = path.basename(f.name || f.testFilePath || '');
      for (const a of f.assertionResults || []) if (a.status === 'failed') out.push(`${rel}::${a.fullName || a.title}`);
      if (f.status === 'failed' && !(f.assertionResults || []).some((a) => a.status === 'failed')) out.push(`${rel}::(file)`);
    }
    return out;
  }
  return null;
}

function runOne(c, root, opt = {}) {
  const t = Date.now();
  const vars = opt.vars || {};
  const cwd = path.resolve(root, fill(c.cwd || '.', vars));
  const reportFile = c.report ? path.resolve(cwd, fill(c.report, vars)) : null;
  if (reportFile) fs.rmSync(reportFile, { force: true }); // 지난 실행의 리포트를 읽지 않게
  const r = spawnSync(fill(c.run, vars), {
    cwd,
    shell: true,
    encoding: 'utf8',
    timeout: (c.timeoutSec || 900) * 1000,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...(opt.env || process.env), CI: process.env.CI || '1', FORCE_COLOR: '0' },
  });
  const out = `${r.stdout || ''}\n${r.stderr || ''}`.replace(/\u001b\[[0-9;]*m/g, '');
  const timedOut = r.error && /ETIMEDOUT/.test(String(r.error.code || r.error));
  const res = {
    name: c.name,
    run: c.run,
    ok: r.status === 0,
    exit: timedOut ? 'timeout' : r.status,
    ms: Date.now() - t,
    tail: out.trim().split('\n').slice(-15).join('\n'),
  };
  if (reportFile) res.failedTests = failedTests(reportFile);
  return res;
}

function git(args, cwd) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** base 커밋에서 같은 검사를 돌린 결과 (캐시) */
function baseline(cfg, checks, opt = {}) {
  const base = cfg.worktree.base;
  git(['fetch', '-q', base.split('/')[0]], cfg.mainRoot);
  const sha = git(['rev-parse', base], cfg.mainRoot);
  if (!sha) return { error: `base 를 찾을 수 없다: ${base}` };
  const keyInput = [checks.map((c) => [c.name, c.run, c.cwd || '', c.report || '', c.timeoutSec || '']), cfg.worktree.setup || ''];
  const key = crypto.createHash('sha256').update(JSON.stringify(keyInput)).digest('hex').slice(0, 16);
  const cacheFile = path.join(cfg.stateDir, `checks-baseline-${sha.slice(0, 12)}-${key}.json`);
  if (fs.existsSync(cacheFile)) return { sha, cached: true, results: JSON.parse(fs.readFileSync(cacheFile, 'utf8')) };

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-baseline-'));
  try {
    if (git(['worktree', 'add', '-q', '--detach', tmp, sha], cfg.mainRoot) === null) return { error: 'base worktree 를 만들지 못했다' };
    if (cfg.worktree.setup) {
      const s = spawnSync(fill(cfg.worktree.setup, { NNN: 'base', slug: 'base', repo: cfg.repo }), { cwd: tmp, shell: true, encoding: 'utf8' });
      if (s.status !== 0) return { error: `base 에서 설치 명령 실패: ${cfg.worktree.setup}` };
    }
    const results = checks.map((c) => runOne(c, tmp, opt));
    for (const r of results) if (envFailure(r)) r.envFail = true;
    // 환경 탓 실패가 있으면 캐시하지 않는다 — 설정을 고치면 바로 다시 돈다
    if (!results.some((r) => r.envFail)) {
      fs.mkdirSync(cfg.stateDir, { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify(results, null, 2));
    }
    return { sha, cached: false, results };
  } finally {
    git(['worktree', 'remove', '--force', tmp], cfg.mainRoot);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * 지금 실패 r 을 base 결과 b 와 견준다.
 *   base 통과 · 없음        → new
 *   base 환경 탓 실패       → new + «base 비교 불가»
 *   둘 다 테스트 이름 있음  → 지금에만 있는 실패 테스트가 있으면 new (newTests), 없으면 existing
 *   이름 없음               → existing + «이름 단위 비교 불가»
 */
function compare(r, b) {
  if (!b || b.ok) return { status: 'new' };
  if (b.envFail) return { status: 'new', note: 'base 비교 불가 — base 가 환경 탓으로 실패 (worktree.setup 확인)' };
  if (Array.isArray(r.failedTests) && Array.isArray(b.failedTests)) {
    const had = new Set(b.failedTests);
    const fresh = r.failedTests.filter((t) => !had.has(t));
    if (fresh.length) return { status: 'new', newTests: fresh };
    if (r.failedTests.length) return { status: 'existing' };
    return { status: 'new', note: '실패했지만 리포트에 실패 테스트 없음' };
  }
  return { status: 'existing', note: '이름 단위 비교 불가 — 검사 이름 단위로만 비교 (report 설정하면 테스트 단위)' };
}

/** opt.vars: {NNN} {port} {db} … 치환 · opt.env: 검사에 넘길 env (run-proof 가 bootstrap 상태로 채움) */
function runChecks({ cfg = loadConfig(), useBaseline = cfg.checksBaseline, vars, env } = {}) {
  const opt = { vars, env };
  const checks = normalize(cfg.checks).filter((c) => c.run);
  if (!checks.length) return { ok: true, configured: false, results: [] };
  const results = checks.map((c) => runOne(c, cfg.root, opt));
  const failed = results.filter((r) => !r.ok);
  let base = null;
  if (failed.length && useBaseline) {
    base = baseline(cfg, checks, opt);
    if (!base.error) {
      for (const r of failed) Object.assign(r, compare(r, base.results.find((x) => x.name === r.name)));
    }
  }
  for (const r of results) if (!r.status) r.status = r.ok ? 'ok' : 'new';
  const ok = !results.some((r) => r.status === 'new');
  return { ok, configured: true, base: base && { sha: base.sha, cached: base.cached, error: base.error }, results };
}

/** 사람용 한 줄: ✅ lint · ❌ pytest (새 실패) · ⚠ e2e (base 에서도 실패) */
function summaryLine(res) {
  if (!res || !res.configured) return '공통 검사 — 설정 없음 (vibe.config.json checks)';
  const mark = { ok: '✅', new: '❌', existing: '⚠' };
  const tag = { ok: '', new: ' (새 실패)', existing: ' (base 에서도 실패, 이번 변경과 무관)' };
  const more = (r) => [
    r.newTests ? ` — 새로 깨진 테스트 ${r.newTests.length}개` : '',
    r.note ? ` [${r.note}]` : '',
  ].join('');
  return `공통 검사: ${res.results.map((r) => `${mark[r.status]} ${r.name}${tag[r.status]}${more(r)}`).join(', ')}`;
}

if (require.main === module) {
  let res;
  try {
    res = runChecks({ useBaseline: process.argv.includes('--no-baseline') ? false : undefined });
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(2);
  }
  const out = arg('out');
  if (out) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(res, null, 2));
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(res, null, 2));
  else {
    console.log(summaryLine(res));
    for (const r of res.results.filter((x) => x.status !== 'ok')) {
      console.log(`\n--- ${r.name} (${r.run}) exit ${r.exit}${r.newTests ? `\n새로 깨진 테스트:\n  ${r.newTests.slice(0, 30).join('\n  ')}` : ''}\n${r.tail}`);
    }
    if (res.base && res.base.error) console.log(`\n(base 비교 못 함: ${res.base.error} — 실패를 모두 새 실패로 본다)`);
  }
  process.exit(res.ok ? 0 : 1);
}

module.exports = { runChecks, summaryLine, normalize, failedTests, envFailure, compare };
