#!/usr/bin/env node
// drive + feature 레시피 뼈대 — spec.md 의 SC 마다 check 블록 하나.
//
//   node tools/drive-scaffold.cjs --id my-feature --specs 010-my-feature [--title "…"] [--force]
//
// 산출 (경로는 vibe.config.json):
//   <featuresDir>/<id>.md          vibe-auto-proof 블록 + SC 목록
//   <drivesDir>/drive-<id>.cjs     SC 마다 TODO check. 채우기 전엔 judge 실패.
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../lib/config.cjs');
const { parseSpecSc, guessVia } = require('./parse-spec-sc.cjs');
const { usesUnityEvidence } = require('./unity-evidence.cjs');

const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const cfg = loadConfig();
const id = arg('id');
const specs = arg('specs');
const title = arg('title', id || 'feature');
if (!id || !/^[a-z][a-z0-9-]*$/.test(id) || !specs) {
  console.error('사용: node tools/drive-scaffold.cjs --id <kebab-id> --specs <NNN-dir> [--title "…"] [--force]');
  process.exit(2);
}

let scList;
try {
  scList = parseSpecSc(specs, cfg);
} catch (e) {
  console.error(String(e.message || e));
  process.exit(1);
}
if (!scList.length) {
  console.error(`SC 없음: ${cfg.specsDir}/${specs}/spec.md — Success Criteria 에 **SC-###** 가 있어야 한다`);
  process.exit(1);
}

const featPath = path.join(cfg.abs(cfg.featuresDir), `${id}.md`);
const drivePath = path.join(cfg.abs(cfg.drivesDir), `drive-${id}.cjs`);
const rel = (p) => path.relative(cfg.root, p).replace(/\\/g, '/');
const unity = usesUnityEvidence(cfg);
for (const p of [featPath, drivePath]) {
  if (fs.existsSync(p) && !args.includes('--force')) {
    console.error(`이미 있음: ${p} (--force 로 덮어쓰기)`);
    process.exit(1);
  }
}

const md = `# ${title}

<!-- vibe-auto-proof
specs: ${specs}
drive: ${rel(drivePath)}
-->

${unity
    ? 'Unity 증명: SC id가 붙은 게임 화면 PNG와 NUnit 테스트 결과 XML을 수집한다.'
    : 'spec 의 SC 를 빠짐없이 증명한다. 수단: screen(캡처) · test(vitest/pytest, 테스트 이름에 SC id) · na(spec 에 [N/A: 이유] 로 미리 표시한 것만).'}

## SC

${scList.map((sc) => (sc.na
    ? `- \`${sc.id}\` na — ${sc.naReason} — ${sc.body}`
    : `- \`${sc.id}\` ${guessVia(sc)} — ${sc.body}`)).join('\n')}

## 사람이 가는 길

- (spec 의 Independent Test · quickstart 경로)

## 돌리기

\`\`\`text
node .specify/extensions/vibe/tools/run-proof.cjs --specs ${specs}
\`\`\`
`;

const checkBlocks = scList.map((sc) => {
  if (sc.na) {
    return `  ev.check({ sc: '${sc.id}', via: 'na', name: ${JSON.stringify(sc.body)}, ok: true, evidence: ${JSON.stringify(sc.naReason)} });`;
  }
  const via = guessVia(sc);
  const hint = via === 'screen'
    ? `const { file } = await ev.shot(page, 'NN-…', '…'); → shots: [file]`
    : `테스트 이름에 '${sc.id}' 를 넣고 testName 에 적는다`;
  return `  // TODO ${sc.id} (${via}) — ${hint}
  ev.check({ sc: '${sc.id}', via: '${via}', name: ${JSON.stringify(sc.body)}, ok: false, todo: true, evidence: 'TODO' });`;
}).join('\n\n');

const needsBrowser = scList.some((sc) => !sc.na && guessVia(sc) === 'screen');
const evidenceHelpers = needsBrowser
  ? 'loadChromium, launchOpts, contextOpts, resolveOut, createEvidence'
  : 'resolveOut, createEvidence';
const openBrowser = needsBrowser ? `
  const browser = await loadChromium().launch(launchOpts());
  const page = await (await browser.newContext(contextOpts())).newPage();

  await page.goto(BASE + '/');
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await ev.shot(page, '01-home', '시작 화면');
` : '';
const closeBrowser = needsBrowser ? '\n  await browser.close();' : '';

const pluginPath = JSON.stringify(path.relative(path.dirname(drivePath), cfg.abs('.specify/extensions/vibe')).replace(/\\/g, '/'));
const js = unity ? `#!/usr/bin/env node
const path = require('path');
const plugin = process.env.VIBE_PLUGIN_ROOT || path.resolve(__dirname, ${pluginPath});
const { collectUnityEvidence } = require(path.join(plugin, 'tools/unity-evidence.cjs'));
const ok = collectUnityEvidence({
  featureId: ${JSON.stringify(id)},
  specs: process.env.SPECS_DIR || ${JSON.stringify(specs)},
  title: ${JSON.stringify(title)},
});
process.exitCode = ok ? 0 : 1;
` : `#!/usr/bin/env node
// ${title} — spec ${specs} 의 SC 증명 drive. TODO 를 채우기 전엔 judge 실패.
const path = require('path');
// 프로젝트에 설치된 vibe 확장 (상대경로 — 내 PC 경로를 파일에 남기지 않는다). run-proof 는 VIBE_PLUGIN_ROOT 를 넣어 준다.
const PLUGIN = process.env.VIBE_PLUGIN_ROOT || path.resolve(__dirname, ${pluginPath});
const { parseSpecSc } = require(path.join(PLUGIN, 'tools/parse-spec-sc.cjs'));
const { ${evidenceHelpers} } = require(path.join(PLUGIN, 'tools/evidence-report.cjs'));

const SPECS = process.env.SPECS_DIR || ${JSON.stringify(specs)};
const BASE = (process.env.BASE || 'http://127.0.0.1:3000').replace(/\\/$/, '');

(async () => {
  const specScList = parseSpecSc(SPECS);
  const ev = createEvidence(resolveOut({ featureId: ${JSON.stringify(id)} }));${openBrowser}

${checkBlocks}

  const ok = ev.checks.every((c) => c.ok);
  ev.writeGallery({ title: ${JSON.stringify(title)}, ok, specScList, summaryLines: ['BASE ' + BASE, 'SPECS ' + SPECS] });
  ev.writeResult({ featureId: ${JSON.stringify(id)}, runId: process.env.RUN_ID, base: BASE, specs: SPECS, ok, specScList, at: new Date().toISOString() });${closeBrowser}
  process.exit(ok ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
`;

fs.mkdirSync(path.dirname(featPath), { recursive: true });
fs.mkdirSync(path.dirname(drivePath), { recursive: true });
fs.writeFileSync(featPath, md, 'utf8');
fs.writeFileSync(drivePath, js, 'utf8');
console.log(`wrote ${rel(featPath)}`);
console.log(`wrote ${rel(drivePath)}`);
console.log(`SC ${scList.length}건: ${scList.map((s) => s.id).join(', ')}`);
