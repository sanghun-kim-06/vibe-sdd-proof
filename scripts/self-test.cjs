#!/usr/bin/env node
// 판정기 셀프 테스트 — 브라우저 없이, 임시 폴더에서.
//   scaffold 가 SC 마다 check 를 만드는지 · TODO 면 FAIL · 채우면 PASS · 일부러 깨면 FAIL
//
//   node scripts/self-test.cjs
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const PLUGIN = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-selftest-'));
const env = { ...process.env, VIBE_PROJECT_ROOT: tmp };
let failed = 0;

function expect(label, cond) {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${label}`);
  if (!cond) failed++;
}

function node(script, args) {
  return spawnSync(process.execPath, [path.join(PLUGIN, script), ...args], { env, encoding: 'utf8' });
}

const specs = '001-demo';
const specDir = path.join(tmp, 'specs', specs);
fs.mkdirSync(specDir, { recursive: true });
fs.writeFileSync(path.join(tmp, 'vibe.config.json'), '{}');
fs.writeFileSync(path.join(specDir, 'spec.md'), `# demo

## Success Criteria

- **SC-001**: 저장하면 화면에 «저장됨» 문구가 보인다.
- **SC-002**: 같은 요청을 두 번 보내도 기록은 한 줄.
- **SC-003**: 운영팀이 주 1회 검토한다. [N/A: 운영 정책]

## Assumptions
`);

const evDir = path.join(tmp, 'verify-out', 'run', 'demo');
fs.mkdirSync(evDir, { recursive: true });
const resultPath = path.join(evDir, 'result.json');
const vitestPath = path.join(tmp, 'verify-out', 'sc-vitest.json');

function judge() {
  return node('tools/judge-sc-evidence.cjs', ['--specs', specs, '--result', resultPath]);
}
function writeResult(checks) {
  fs.writeFileSync(resultPath, JSON.stringify({ checks }));
}

try {
  // 1. parse
  const parsed = JSON.parse(node('tools/parse-spec-sc.cjs', ['--specs', specs]).stdout);
  expect('SC 3건 읽음', parsed.length === 3);
  expect('SC-003 N/A 인식', parsed[2].na && parsed[2].naReason === '운영 정책');

  // 2. scaffold
  const sc = node('tools/drive-scaffold.cjs', ['--id', 'demo', '--specs', specs]);
  const drive = path.join(tmp, 'verify', 'drives', 'drive-demo.cjs');
  expect('scaffold 성공', sc.status === 0 && fs.existsSync(drive));
  const js = fs.existsSync(drive) ? fs.readFileSync(drive, 'utf8') : '';
  expect('SC 마다 check 블록', ['SC-001', 'SC-002', 'SC-003'].every((id) => js.includes(`sc: '${id}'`)));
  const resolved = JSON.parse(node('tools/resolve-auto-proof.cjs', ['--specs', specs]).stdout);
  expect('resolve 가 drive 찾음', resolved.length === 1 && resolved[0].featureId === 'demo');

  // 3. TODO 그대로 → FAIL
  writeResult([
    { sc: 'SC-001', via: 'screen', name: 'a', ok: false, todo: true, evidence: 'TODO' },
    { sc: 'SC-002', via: 'test', name: 'b', ok: false, todo: true, evidence: 'TODO' },
    { sc: 'SC-003', via: 'na', name: 'c', ok: true },
  ]);
  expect('TODO 상태 → FAIL', judge().status === 1);

  // 4. 채움 → PASS
  fs.writeFileSync(path.join(evDir, '02-saved.png'), '');
  fs.writeFileSync(vitestPath, JSON.stringify({
    testResults: [{ assertionResults: [{ fullName: 'queue SC-002 두 번 보내도 한 줄', status: 'passed' }] }],
  }));
  const good = [
    { sc: 'SC-001', via: 'screen', name: 'a', ok: true, shots: ['02-saved.png'] },
    { sc: 'SC-002', via: 'test', name: 'b', ok: true, testName: 'SC-002 두 번 보내도 한 줄' },
    { sc: 'SC-003', via: 'na', name: 'c', ok: true },
  ];
  writeResult(good);
  expect('채운 뒤 → PASS', judge().status === 0);

  // 5. 일부러 깨기
  const cases = [
    ['SC 하나 빠짐', good.filter((c) => c.sc !== 'SC-001')],
    ['spec 에 없는 sc', [...good, { sc: 'SC-099', via: 'test', name: 'x', ok: true }]],
    ['screen 인데 캡처 없음', good.map((c) => (c.sc === 'SC-001' ? { ...c, shots: [] } : c))],
    ['캡처 파일 실재 안 함', good.map((c) => (c.sc === 'SC-001' ? { ...c, shots: ['nope.png'] } : c))],
    ['via 이상값', good.map((c) => (c.sc === 'SC-001' ? { ...c, via: 'foo' } : c))],
    ['구현 중 N/A', good.map((c) => (c.sc === 'SC-002' ? { ...c, via: 'na' } : c))],
  ];
  for (const [label, checks] of cases) {
    writeResult(checks);
    expect(`깨기: ${label} → FAIL`, judge().status === 1);
  }
  writeResult(good);
  fs.writeFileSync(vitestPath, JSON.stringify({
    testResults: [{ assertionResults: [{ fullName: 'queue SC-002 두 번 보내도 한 줄', status: 'failed' }] }],
  }));
  expect('깨기: 테스트 실패 → FAIL', judge().status === 1);
  fs.rmSync(vitestPath);
  expect('깨기: 테스트 리포트 없음 → FAIL', judge().status === 1);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(failed ? `self-test FAIL ${failed}건` : 'self-test ok');
process.exit(failed ? 1 : 0);
