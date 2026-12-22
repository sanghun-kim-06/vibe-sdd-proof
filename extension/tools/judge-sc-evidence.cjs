#!/usr/bin/env node
// spec.md SC ↔ result.json 대조.
//
//   node tools/judge-sc-evidence.cjs --specs <NNN-dir> --result <result.json> [--vitest r.json] [--pytest r.json]
//
// 실패 조건
//   - 증명 없는 SC / spec 에 없는 sc
//   - via 가 screen|test|na 가 아님
//   - na 인데 spec.md 에 [N/A: …] 표시 없음 (구현 중 N/A 금지)
//   - screen 인데 shots[] PNG 가 result.json 옆에 없음
//   - test 인데 vitest/pytest JSON 리포트에서 SC id 테스트를 못 찾거나 실패
//   - TODO 가 남았거나 ok:false
//   - 화면 SC(보인다 · 화면 · 표시…) 인데 via:screen 0개 · via:test 1개 이상 ([화면 아님: 이유] 로 면제)
const fs = require('fs');
const path = require('path');
const { loadConfig, fill } = require('../lib/config.cjs');
const { parseSpecSc, screenWord } = require('./parse-spec-sc.cjs');
const { readNUnit, nunitForSc } = require('../lib/nunit.cjs');

const ALLOWED_VIA = new Set(['screen', 'test', 'na']);

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : null;
}

function loadJson(p) {
  if (!p || !fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

// Python 식별자에는 하이픈이 안 되므로 SC002 · SC_002 도 인정
function labelHasSc(label, id) {
  const s = String(label);
  return [id, id.replace(/-/g, ''), id.replace(/-/g, '_')].some((n) => s.includes(n));
}

/** vitest JSON 리포터: 트리를 돌며 fullName/title 에 SC id 가 있는 항목 */
function findInVitest(report, id) {
  const hits = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    const label = node.fullName || node.title || '';
    if (label && node.status && labelHasSc(label, id)) hits.push({ label, status: node.status });
    Object.values(node).forEach((v) => v && typeof v === 'object' && walk(v));
  };
  if (report) walk(report);
  return hits;
}

/** pytest-json-report: tests[].nodeid + outcome */
function findInPytest(report, id) {
  const tests = (report && Array.isArray(report.tests)) ? report.tests : [];
  return tests
    .filter((t) => labelHasSc(t.nodeid || '', id))
    .map((t) => ({ label: t.nodeid, status: t.outcome }));
}

function judge({ specs, resultPath, vitestPath, pytestPath, cfg = loadConfig() }) {
  const specSc = parseSpecSc(specs, cfg);
  if (!specSc.length) return { ok: false, failures: ['spec 에 SC 없음'], specSc, naCount: 0 };

  const result = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
  const checks = result.checks || [];
  const resultDir = path.dirname(path.resolve(resultPath));
  const failures = [];
  const nunit = [];
  for (const error of result.unityErrors || []) failures.push(`Unity XML 읽기 실패: ${error}`);
  for (const relative of result.unityReports || []) {
    try {
      if (!/^unity-tests\/\d+\.xml$/.test(relative)) throw new Error('Unity 결과 경로가 잘못되었습니다');
      nunit.push(...readNUnit(path.join(resultDir, relative)));
    } catch (error) {
      failures.push(`Unity XML 읽기 실패: ${relative} (${error.message})`);
    }
  }

  // 리포트 경로: --vitest/--pytest > check.testReport > 설정(testReports, {runId} 치환)
  const runVars = { runId: result.runId || '' };
  const fromChecks = checks.map((c) => c.testReport).filter(Boolean);
  const vPaths = vitestPath ? [vitestPath] : [...fromChecks.filter((p) => /vitest/i.test(p)), cfg.abs(fill(cfg.testReports.vitest, runVars))];
  const pPaths = pytestPath ? [pytestPath] : [...fromChecks.filter((p) => /pytest/i.test(p)), cfg.abs(fill(cfg.testReports.pytest, runVars))];
  const vitest = vPaths.map(loadJson).filter(Boolean);
  const pytest = pPaths.map(loadJson).filter(Boolean);
  const vPath = [...new Set(vPaths)].join(',');
  const pPath = [...new Set(pPaths)].join(',');

  const specIds = new Set(specSc.map((s) => s.id));
  const naIds = new Set(specSc.filter((s) => s.na).map((s) => s.id));
  const checked = new Set(checks.map((c) => c.sc).filter(Boolean));

  for (const sc of specSc) {
    if (!checked.has(sc.id)) failures.push(`증명 없는 SC: ${sc.id}`);
  }

  // 화면 SC(예외 없음) 는 screen check 가 하나는 있어야 한다 — test 뿐이면 FAIL
  for (const sc of specSc) {
    if (sc.na || sc.screenExempt) continue;
    const word = screenWord(sc.body);
    if (!word) continue;
    const own = checks.filter((c) => c.sc === sc.id);
    const nScreen = own.filter((c) => c.via === 'screen').length;
    const nTest = own.filter((c) => c.via === 'test').length;
    if (nScreen === 0 && nTest >= 1) {
      failures.push(`${sc.id} 화면 SC(«${word}») 인데 via:test 뿐 — drive 에 via:screen check 를 더하고 plan.md «SC 증명 수단» 표를 screen 으로. 화면이 아니면 spec 에 [화면 아님: 이유] (사람이 붙임)`);
    }
  }

  for (const c of checks) {
    const tag = c.sc || c.name;
    if (c.sc && !specIds.has(c.sc)) failures.push(`spec 에 없는 sc: ${c.sc} (${c.name})`);
    if (!ALLOWED_VIA.has(c.via)) {
      failures.push(`${tag} via:${c.via || '(비어 있음)'} — screen|test|na 만 허용`);
      continue;
    }
    if (c.todo || c.evidence === 'TODO') failures.push(`TODO 미완: ${tag}`);

    if (c.via === 'na') {
      if (!c.sc || !naIds.has(c.sc)) failures.push(`구현 중 N/A 금지 (spec 에 [N/A] 없음): ${tag}`);
      continue;
    }
    if (!c.ok) failures.push(`check 실패: ${tag} ${c.name}`);

    if (c.via === 'screen') {
      const pngs = (Array.isArray(c.shots) ? c.shots : []).filter((s) => /\.png$/i.test(String(s)));
      if (!pngs.length) failures.push(`${tag} via:screen 인데 캡처 없음`);
      for (const f of pngs) {
        if (!fs.existsSync(path.join(resultDir, f))) failures.push(`${tag} via:screen 인데 캡처 파일 없음: ${f}`);
      }
    }

    if (c.via === 'test' && c.sc) {
      const isNUnit = c.testRunner === 'nunit';
      const hits = isNUnit ? nunitForSc(nunit, c.sc)
        : [...vitest.flatMap((r) => findInVitest(r, c.sc)), ...pytest.flatMap((r) => findInPytest(r, c.sc))];
      const passed = (h) => isNUnit ? h.status === 'Passed' : /^pass/i.test(String(h.status));
      const source = isNUnit ? 'Unity NUnit XML' : `vitest=${vPath} pytest=${pPath}`;
      if (!hits.length) {
        failures.push(`${tag} via:test 인데 리포트에서 테스트 못 찾음 (${source})`);
      } else if (!hits.every(passed)) {
        failures.push(`${tag} via:test 인데 테스트 실패: ${hits.filter((h) => !passed(h)).map((h) => h.label).join(', ')}`);
      }
    }
  }

  return { ok: failures.length === 0, failures, specSc, naCount: naIds.size, checks: checks.length };
}

if (require.main === module) {
  const specs = arg('specs');
  const resultPath = arg('result');
  if (!specs || !resultPath) {
    console.error('사용: node tools/judge-sc-evidence.cjs --specs <NNN-dir> --result <result.json> [--vitest …] [--pytest …]');
    process.exit(2);
  }
  const r = judge({ specs, resultPath, vitestPath: arg('vitest'), pytestPath: arg('pytest') });
  console.log(`SC ${r.specSc.length}건 · checks ${r.checks || 0} · N/A ${r.naCount}건`);
  if (!r.ok) {
    console.error('JUDGE FAIL');
    r.failures.forEach((f) => console.error(`  - ${f}`));
    process.exit(1);
  }
  console.log(`JUDGE PASS · N/A ${r.naCount}건`);
  console.log('SC 표 의미 검토 필요 — 근거가 SC 문장을 재는지 사람이 확인');
}

module.exports = { judge };
