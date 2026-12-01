#!/usr/bin/env node
// 공통 검사 — 린트 · 타입 · 전체 테스트 · 빌드처럼 개발자가 관리하는 명령을 그대로 돌린다.
//
//   node tools/run-checks.cjs [--no-baseline] [--out <checks.json>] [--json]
//
// 설정: vibe.config.json  "checks": "npm run verify"  또는  [{ name, run, cwd?, timeoutSec? }]
// base 기준 비교 (checksBaseline, 기본 켬):
//   지금 실패 + base 에서도 실패 → «기존 실패» — 표시만, 막지 않음 (이번 기능 책임 아님)
//   지금 실패 + base 에선 통과   → «새 실패» — 막음
// base 결과는 base 커밋마다 한 번만 돌리고 stateDir 에 남겨 다시 쓴다.
// exit 0 = 새 실패 없음, 1 = 새 실패 있음, 2 = 사용법 · 설정 오류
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
    : { name: c.name || `check${i + 1}`, run: c.run, cwd: c.cwd, timeoutSec: c.timeoutSec }));
}

function runOne(c, root) {
  const t = Date.now();
  const r = spawnSync(c.run, {
    cwd: path.resolve(root, c.cwd || '.'),
    shell: true,
    encoding: 'utf8',
    timeout: (c.timeoutSec || 900) * 1000,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, CI: process.env.CI || '1', FORCE_COLOR: '0' },
  });
  const out = `${r.stdout || ''}\n${r.stderr || ''}`.replace(/\u001b\[[0-9;]*m/g, '');
  const timedOut = r.error && /ETIMEDOUT/.test(String(r.error.code || r.error));
  return {
    name: c.name,
    run: c.run,
    ok: r.status === 0,
    exit: timedOut ? 'timeout' : r.status,
    ms: Date.now() - t,
    tail: out.trim().split('\n').slice(-15).join('\n'),
  };
}

function git(args, cwd) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** base 커밋에서 같은 검사를 돌린 결과 (캐시) */
function baseline(cfg, checks) {
  const base = cfg.worktree.base;
  git(['fetch', '-q', base.split('/')[0]], cfg.mainRoot);
  const sha = git(['rev-parse', base], cfg.mainRoot);
  if (!sha) return { error: `base 를 찾을 수 없다: ${base}` };
  const key = Buffer.from(JSON.stringify(checks.map((c) => [c.name, c.run, c.cwd || '']))).toString('base64').replace(/[^a-z0-9]/gi, '').slice(0, 16);
  const cacheFile = path.join(cfg.stateDir, `checks-baseline-${sha.slice(0, 12)}-${key}.json`);
  if (fs.existsSync(cacheFile)) return { sha, cached: true, results: JSON.parse(fs.readFileSync(cacheFile, 'utf8')) };

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-baseline-'));
  try {
    if (git(['worktree', 'add', '-q', '--detach', tmp, sha], cfg.mainRoot) === null) return { error: 'base worktree 를 만들지 못했다' };
    if (cfg.worktree.setup) {
      const s = spawnSync(fill(cfg.worktree.setup, { NNN: 'base', slug: 'base', repo: cfg.repo }), { cwd: tmp, shell: true, encoding: 'utf8' });
      if (s.status !== 0) return { error: `base 에서 설치 명령 실패: ${cfg.worktree.setup}` };
    }
    const results = checks.map((c) => runOne(c, tmp));
    fs.mkdirSync(cfg.stateDir, { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(results, null, 2));
    return { sha, cached: false, results };
  } finally {
    git(['worktree', 'remove', '--force', tmp], cfg.mainRoot);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function runChecks({ cfg = loadConfig(), useBaseline = cfg.checksBaseline } = {}) {
  const checks = normalize(cfg.checks).filter((c) => c.run);
  if (!checks.length) return { ok: true, configured: false, results: [] };
  const results = checks.map((c) => runOne(c, cfg.root));
  const failed = results.filter((r) => !r.ok);
  let base = null;
  if (failed.length && useBaseline) {
    base = baseline(cfg, checks);
    if (!base.error) {
      for (const r of failed) {
        const b = base.results.find((x) => x.name === r.name);
        r.status = b && !b.ok ? 'existing' : 'new';
      }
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
  const tag = { ok: '', new: ' (새 실패)', existing: ' (base 에서도 실패 — 이번 변경과 무관)' };
  return `공통 검사 ${res.results.map((r) => `${mark[r.status]} ${r.name}${tag[r.status]}`).join(' · ')}`;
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
      console.log(`\n--- ${r.name} (${r.run}) exit ${r.exit}\n${r.tail}`);
    }
    if (res.base && res.base.error) console.log(`\n(base 비교 못 함: ${res.base.error} — 실패를 모두 새 실패로 본다)`);
  }
  process.exit(res.ok ? 0 : 1);
}

module.exports = { runChecks, summaryLine, normalize };
