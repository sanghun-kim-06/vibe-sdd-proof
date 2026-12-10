const fs = require('fs');
const path = require('path');
const { loadConfig, fill } = require('../lib/config.cjs');
const { readNUnit, nunitForSc } = require('../lib/nunit.cjs');
const { parseSpecSc, guessVia } = require('./parse-spec-sc.cjs');
const { createEvidence, resolveOut } = require('./evidence-report.cjs');

function usesUnityEvidence(cfg) {
  return cfg.unity.enabled ?? fs.existsSync(cfg.abs('ProjectSettings/ProjectVersion.txt'));
}

function collectUnityEvidence({ featureId, specs, title }, cfg = loadConfig()) {
  const specScList = parseSpecSc(specs, cfg);
  const out = resolveOut({ featureId }, cfg);
  const runId = process.env.RUN_ID;
  const input = cfg.abs(fill(cfg.unity.evidenceDir, { runId, evidenceDir: cfg.evidenceDir, featureId }));
  const ev = createEvidence(out);
  const files = fs.existsSync(input) ? fs.readdirSync(input, { withFileTypes: true }).filter((f) => f.isFile()).map((f) => f.name).sort() : [];
  const reports = [];
  const tests = [];
  const errors = [];
  for (const name of files.filter((name) => /\.xml$/i.test(name))) {
    try {
      const file = path.join(input, name);
      const cases = readNUnit(file);
      const relative = `unity-tests/${reports.length + 1}.xml`;
      fs.mkdirSync(path.join(out, 'unity-tests'), { recursive: true });
      fs.copyFileSync(file, path.join(out, relative));
      reports.push(relative);
      tests.push(...cases);
    } catch (error) {
      errors.push(`${name}: ${error.message}`);
    }
  }

  for (const sc of specScList) {
    if (sc.na) {
      ev.check({ sc: sc.id, via: 'na', name: sc.body, ok: true, evidence: sc.naReason });
      continue;
    }
    const via = guessVia(sc);
    const matches = nunitForSc(tests, sc.id);
    const pattern = new RegExp(`^${sc.id}(?:[-_.][a-z0-9._-]+)?\\.png$`, 'i');
    const images = files.filter((name) => pattern.test(name));
    if (matches.length || (via === 'test' && !images.length)) {
      ev.check({ sc: sc.id, via: 'test', name: sc.body, testRunner: 'nunit',
        ok: !errors.length && matches.length > 0 && matches.every((test) => test.status === 'Passed'),
        evidence: matches.length ? matches.map((test) => `${test.label} [${test.status}]`).join(' / ') : 'NUnit 테스트 없음' });
    }

    if (images.length || via === 'screen') {
      const shots = [];
      const invalid = [];
      for (const name of images) {
        try {
          shots.push(ev.importPng(path.join(input, name), `${sc.id}-${shots.length + 1}`, name).file);
        } catch (error) {
          invalid.push(`${name}: ${error.message}`);
        }
      }
      ev.check({ sc: sc.id, via: 'screen', name: sc.body, ok: shots.length > 0 && !invalid.length, shots,
        evidence: invalid.join(' / ') || (shots.length ? 'Unity 화면' : 'Unity 화면 PNG 없음') });
    }
  }

  const ok = specScList.length > 0 && !errors.length && ev.checks.every((check) => check.ok);
  ev.writeGallery({ title, ok, specScList, summaryLines: [`Unity 증명 입력: ${path.relative(cfg.root, input)}`, ...errors] });
  ev.writeResult({ title, featureId, runId, specs, ok, specScList, unityReports: reports, unityErrors: errors });
  return ok;
}

module.exports = { usesUnityEvidence, collectUnityEvidence };
