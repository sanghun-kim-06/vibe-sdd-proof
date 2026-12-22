#!/usr/bin/env node
// 한 기능의 증거를 끝까지: drive 찾기 → 실행 → judge.
//
//   node tools/run-proof.cjs --specs 010-my-feature [--base http://127.0.0.1:8110] [--run-id x]
//
// 먼저: bootstrap 상태가 있으면 서버 재시작(proof.restartServer), proof.prepare 명령, 공통 검사(checks — 새 실패면 FAIL, --no-checks 로 끔).
// BASE 를 안 주면 bootstrap 상태 파일에서 찾는다.
// 끝에 index.html 경로와 JUDGE 결과를 찍는다. 실패면 exit 1.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadConfig, PLUGIN_ROOT, fill } = require('../lib/config.cjs');
const { resolveAutoProof } = require('./resolve-auto-proof.cjs');
const { judge } = require('./judge-sc-evidence.cjs');
const { runChecks, summaryLine } = require('./run-checks.cjs');
const { runTimedSync } = require('../lib/run-timed.cjs');
const { checkLock, describe } = require('../lib/lock.cjs');

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : null;
}

const cfg = loadConfig();
const specs = arg('specs');
if (!specs) {
  console.error('사용: node tools/run-proof.cjs --specs <NNN-dir> [--base URL] [--run-id ID]');
  process.exit(2);
}

/** 이 worktree 의 bootstrap 상태 — 기능(NNN.json) · 작은 수정(NNN-slug.json) 둘 다. 이 폴더에서 띄운 것을 우선 */
function findState() {
  const num = (specs.match(/^(\d+)/) || [])[1];
  if (!num || !fs.existsSync(cfg.stateDir)) return null;
  const NNN = num.padStart(3, '0');
  const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  const states = fs.readdirSync(cfg.stateDir)
    .filter((f) => f === `${NNN}.json` || (f.startsWith(`${NNN}-`) && f.endsWith('.json') && !f.endsWith('-server.log')))
    .map((f) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(cfg.stateDir, f), 'utf8'));
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  return states.find((s) => same(s.worktree, cfg.root)) || states.find((s) => !s.tweak) || null;
}
const state = findState();
const baseFromState = () => (state ? state.base : null);

const found = resolveAutoProof(specs, cfg);
if (!found.length) {
  console.error(`drive 없음: ${cfg.featuresDir}/*.md 에 specs: ${specs} 인 vibe-auto-proof 블록이 없다 (drive-scaffold 먼저)`);
  process.exit(1);
}

const runId = arg('run-id') || process.env.RUN_ID || new Date().toISOString().replace(/[:.]/g, '-');

// 증명한 커밋 — publish-report 가 댓글 표식(head=)에 이 SHA 를 쓴다. 준비 · 검사 · drive 가 돌기 전 HEAD 를 잡는다.
// 커밋 안 된 변경이 있으면 SHA 가 증명한 코드를 가리키지 못하므로 dirty 로 남긴다 (댓글은 거부된다).
const gitOut = (a) => spawnSync('git', a, { cwd: cfg.root, encoding: 'utf8' });
const provedHead = gitOut(['rev-parse', 'HEAD']);
const provedDirty = gitOut(['status', '--porcelain', '-uno']);
const seal = {
  head: provedHead.status === 0 ? provedHead.stdout.trim() : null,
  dirty: provedDirty.status === 0 ? provedDirty.stdout.trim().split(/\r?\n/).filter(Boolean).slice(0, 20) : [],
  runId,
  at: new Date().toISOString(),
};

// 채점 기준이 바뀌었으면 서버 · 검사를 돌리기 전에 멈춘다. 기존 테스트 · 다른 기능의 스펙은 표시만 (출시 때 막는다)
let lock;
try {
  lock = checkLock({ cfg, specs });
} catch (e) {
  console.error(`JUDGE FAIL\n  - 채점 기준을 확인하지 못했다: ${e.message}`);
  process.exit(1);
}
if (lock.skipped) console.log(`채점 기준 확인: ${lock.skipped}`);
const lockOpen = lock.items.filter((x) => !x.approved);
const lockHard = lockOpen.filter((x) => x.hard);
if (lockHard.length) {
  console.error('JUDGE FAIL');
  lockHard.forEach((x) => console.error(`  - 채점 기준이 바뀌었다: ${describe(x)}`));
  console.error('되돌리거나, 사용자에게 전후를 보이고 승인받는다. 구현 담당은 스스로 승인하지 않고 blocked 로 돌려준다.');
  process.exit(1);
}
lockOpen.forEach((x) => console.log(`⚠ 출시 전에 승인 필요: ${describe(x)}`));
lock.notes.forEach((n) => console.log(`참고: ${n}`));

// 준비: 서버를 새 코드로 → 설정된 준비 명령(테스트 리포트 등)을 순서대로
if (cfg.proof.restartServer && state && !arg('base') && !process.env.BASE) {
  const r = spawnSync(process.execPath, [path.join(PLUGIN_ROOT, 'scripts/bootstrap.cjs'), 'restart', '--number', String(parseInt(state.number, 10)),
    ...(state.tweak ? ['--tweak', '--slug', state.slug] : [])],
    { stdio: 'inherit', cwd: cfg.root });
  if (r.status !== 0) {
    console.error('서버 재시작 실패 — bootstrap doctor 로 확인');
    process.exit(1);
  }
}
// prepare · checks 에 넘길 치환값과 env — 기능별 DB · 포트 (worktree 끼리 같은 DB 를 쓰지 않게)
const vars = {
  runId,
  repo: cfg.repo,
  worktree: cfg.root,
  ...(state ? { NNN: state.number, slug: state.slug, port: state.port, db: state.db || '' } : {}),
};
let prepEnv = process.env;
if (cfg.proof.env === 'server') {
  if (!state) console.error('proof.env=server 인데 bootstrap 상태가 없다 — 지금 셸의 env 로 돈다');
  else {
    prepEnv = { ...process.env, PORT: String(state.port) };
    for (const [k, v] of Object.entries(cfg.server.env || {})) prepEnv[k] = fill(v, vars);
  }
}

// 하나라도 실패(0 아닌 종료 · 시간 초과)하면 판정은 FAIL. 나머지 단계는 계속 돌려 보고서는 남긴다.
const prepFailures = [];
for (const c of cfg.proof.prepare || []) {
  const command = fill(c, vars);
  console.log(`$ ${command}`);
  const sec = cfg.proof.timeoutSec || 900;
  const r = runTimedSync(command, { timeoutSec: sec, cwd: cfg.root, env: prepEnv });
  let failure = null;
  if (r.timedOut) failure = `준비 명령 시간 초과 (${sec}초, proof.timeoutSec) — 멈춤 · 잠금 대기일 수 있다: ${command}`;
  else if (r.status !== 0) failure = `준비 명령 실패 (exit ${r.status}): ${command}`;
  if (failure) {
    prepFailures.push(failure);
    console.error(`${failure} — 계속하지만 판정은 FAIL`);
  }
}

// 공통 검사 (린트 · 전체 테스트 · 빌드 — 개발자가 관리하는 명령). 새 실패만 막는다.
let checks = null;
if (!process.argv.includes('--no-checks')) {
  checks = runChecks({ cfg, vars, env: prepEnv });
  console.log(`\n${summaryLine(checks)}`);
  for (const r of checks.results.filter((x) => x.status === 'new')) console.error(`--- ${r.name} (${r.run}) exit ${r.exit}\n${r.tail}`);
}

const base = arg('base') || process.env.BASE || baseFromState();
let allOk = (!checks || checks.ok) && !prepFailures.length;

for (const f of found) {
  console.log(`\n== ${f.featureId} · ${f.drive}`);
  const env = { ...process.env, RUN_ID: runId, SPECS_DIR: specs, VIBE_PLUGIN_ROOT: PLUGIN_ROOT, VIBE_PROJECT_ROOT: cfg.root };
  if (base) env.BASE = base;
  delete env.VERIFY_OUT;
  const r = spawnSync(process.execPath, [cfg.abs(f.drive)], { stdio: 'inherit', cwd: cfg.root, env });
  if (r.status !== 0) console.error(`drive exit ${r.status}`);

  const outDir = path.join(cfg.abs(cfg.evidenceDir), runId, f.featureId);
  const resultPath = path.join(outDir, 'result.json');
  if (!fs.existsSync(resultPath)) {
    console.error(`result.json 없음: ${resultPath}`);
    allOk = false;
    continue;
  }
  fs.writeFileSync(path.join(outDir, 'seal.json'), JSON.stringify(seal, null, 2));
  if (lock.items.length || lock.notes.length) {
    fs.writeFileSync(path.join(outDir, 'lock.json'), JSON.stringify({ items: lock.items, notes: lock.notes }, null, 2));
    const page = path.join(outDir, 'index.html');
    if (fs.existsSync(page)) {
      const safe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const rows = lock.items.map((x) => `<p>${x.approved ? '승인됨' : '⚠ 승인 필요'}</p><pre>${safe(describe(x))}</pre>`).join('\n');
      const block = `<h2>채점 기준 변경</h2>\n${rows}\n${lock.notes.map((n) => `<p class="meta">${safe(n)}</p>`).join('\n')}\n<h2>Success Criteria</h2>`;
      fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('<h2>Success Criteria</h2>', () => block));
    }
  }
  // publish-report 가 댓글에 준비 실패를 적는다
  fs.writeFileSync(path.join(outDir, 'prepare.json'), JSON.stringify({ ok: !prepFailures.length, failures: prepFailures }, null, 2));
  // 공통 검사 결과를 보고서 옆에 · 보고서 맨 위에
  if (checks) {
    fs.writeFileSync(path.join(outDir, 'checks.json'), JSON.stringify(checks, null, 2));
    const html = path.join(outDir, 'index.html');
    if (fs.existsSync(html)) {
      const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const fails = checks.results.filter((x) => x.status !== 'ok')
        .map((x) => `<details><summary>${esc(x.name)} — ${x.status === 'new' ? '새 실패' : 'base 에서도 실패'}${x.note ? ` [${esc(x.note)}]` : ''}</summary>${x.newTests ? `<p>새로 깨진 테스트</p><pre>${esc(x.newTests.join('\n'))}</pre>` : ''}<pre>${esc(x.tail)}</pre></details>`).join('\n');
      const block = `<h2>공통 검사</h2>\n<p class="meta">${esc(summaryLine(checks))}</p>\n${fails}\n<h2>Success Criteria</h2>`;
      fs.writeFileSync(html, fs.readFileSync(html, 'utf8').replace('<h2>Success Criteria</h2>', block));
    }
  }

  const j = judge({ specs, resultPath, cfg });
  console.log(`SC ${j.specSc.length}건 · N/A ${j.naCount}건`);
  const checkFailures = checks && !checks.ok
    ? checks.results.filter((x) => x.status === 'new').map((x) => `공통 검사 새 실패: ${x.name} (exit ${x.exit})`)
    : [];
  const failures = [...prepFailures, ...checkFailures, ...(j.ok ? [] : j.failures)];
  if (j.ok && !prepFailures.length && !checkFailures.length) {
    console.log('JUDGE PASS');
  } else {
    allOk = false;
    console.error('JUDGE FAIL');
    failures.forEach((x) => console.error(`  - ${x}`));
  }
  console.log(`보고서: ${path.join(outDir, 'index.html')}`);
}

console.log('SC 표 의미 검토 필요 — 근거가 SC 문장을 재는지 사람이 확인');
process.exit(allOk ? 0 : 1);
