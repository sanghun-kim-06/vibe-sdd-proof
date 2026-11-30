#!/usr/bin/env node
// 한 기능의 증거를 끝까지: drive 찾기 → 실행 → judge.
//
//   node tools/run-proof.cjs --specs 010-my-feature [--base http://127.0.0.1:8110] [--run-id x]
//
// BASE 를 안 주면 bootstrap 상태 파일에서 찾는다.
// 끝에 index.html 경로와 JUDGE 결과를 찍는다. 실패면 exit 1.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadConfig, PLUGIN_ROOT } = require('../lib/config.cjs');
const { resolveAutoProof } = require('./resolve-auto-proof.cjs');
const { judge } = require('./judge-sc-evidence.cjs');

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

function baseFromState() {
  const num = (specs.match(/^(\d+)/) || [])[1];
  if (!num) return null;
  const f = path.join(cfg.stateDir, `${num.padStart(3, '0')}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).base : null;
}

const found = resolveAutoProof(specs, cfg);
if (!found.length) {
  console.error(`drive 없음: ${cfg.featuresDir}/*.md 에 specs: ${specs} 인 vibe-auto-proof 블록이 없다 (drive-scaffold 먼저)`);
  process.exit(1);
}

const base = arg('base') || process.env.BASE || baseFromState();
const runId = arg('run-id') || process.env.RUN_ID || new Date().toISOString().replace(/[:.]/g, '-');
let allOk = true;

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
  const j = judge({ specs, resultPath, cfg });
  console.log(`SC ${j.specSc.length}건 · N/A ${j.naCount}건`);
  if (j.ok) {
    console.log('JUDGE PASS');
  } else {
    allOk = false;
    console.error('JUDGE FAIL');
    j.failures.forEach((x) => console.error(`  - ${x}`));
  }
  console.log(`보고서: ${path.join(outDir, 'index.html')}`);
}

console.log('SC 표 의미 검토 필요 — 근거가 SC 문장을 재는지 사람이 확인');
process.exit(allOk ? 0 : 1);
