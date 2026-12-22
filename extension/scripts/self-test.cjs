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
- **SC-004**: 화면에 «x» 가 보인다 [화면 아님: 함수 반환 문구]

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
  const { resolveModels } = require('../lib/config.cjs');
  const codex = resolveModels({ models: { host: 'codex' } });
  expect('Codex 역할별 모델은 기본적으로 상속', [codex.judgment, codex.build, codex.run].every((value) => value === 'inherit'));
  const custom = { host: 'codex', available: ['confirmed-model'], build: 'confirmed-model' };
  expect('Codex의 확인된 모델 ID 사용', resolveModels({ models: custom }).build === 'confirmed-model');
  let rejectedModel = false;
  try {
    resolveModels({ models: { ...custom, build: 'opus' } });
  } catch (error) {
    rejectedModel = /models.available/.test(error.message);
  }
  expect('Codex의 확인되지 않은 모델 ID 거부', rejectedModel);

  // 1. parse
  const parsed = JSON.parse(node('tools/parse-spec-sc.cjs', ['--specs', specs]).stdout);
  expect('SC 4건 읽음', parsed.length === 4);
  expect('SC-003 N/A 인식', parsed[2].na && parsed[2].naReason === '운영 정책');
  expect('SC-004 [화면 아님] 인식', parsed[3].screenExempt === true && parsed[3].screenExemptReason === '함수 반환 문구' && !/화면 아님/.test(parsed[3].body));
  expect('SC-001 은 예외 아님', parsed[0].screenExempt === false);

  // 2. scaffold
  const sc = node('tools/drive-scaffold.cjs', ['--id', 'demo', '--specs', specs]);
  const drive = path.join(tmp, 'verify', 'drives', 'drive-demo.cjs');
  expect('scaffold 성공', sc.status === 0 && fs.existsSync(drive));
  const js = fs.existsSync(drive) ? fs.readFileSync(drive, 'utf8') : '';
  expect('SC 마다 check 블록', ['SC-001', 'SC-002', 'SC-003', 'SC-004'].every((id) => js.includes(`sc: '${id}'`)));
  const resolved = JSON.parse(node('tools/resolve-auto-proof.cjs', ['--specs', specs]).stdout);
  expect('resolve 가 drive 찾음', resolved.length === 1 && resolved[0].featureId === 'demo');
  expect('scaffold 한 drive · 레시피에 절대경로 없음', node('tools/check-paths.cjs', ['--specs', specs]).status === 0);

  expect('화면 SC가 있으면 기존 브라우저 증명 준비 유지', js.includes('await loadChromium().launch(launchOpts())'));

  const headlessSpecs = '002-headless';
  const headlessSpecDir = path.join(tmp, 'specs', headlessSpecs);
  fs.mkdirSync(headlessSpecDir);
  fs.writeFileSync(path.join(headlessSpecDir, 'spec.md'), `## Success Criteria

- **SC-001**: 운영팀이 검토한다. [N/A: 수동 검토]
`);
  const headlessScaffold = node('tools/drive-scaffold.cjs', ['--id', 'headless', '--specs', headlessSpecs]);
  expect('화면 없는 SC의 scaffold 성공', headlessScaffold.status === 0);
  const headlessProof = node('tools/run-proof.cjs', ['--specs', headlessSpecs, '--run-id', 'headless-selftest']);
  const headlessOut = path.join(tmp, 'verify-out', 'headless-selftest', 'headless');
  expect('Playwright 없이 화면 없는 SC 판정 및 보고서 작성',
    headlessProof.status === 0 && /JUDGE PASS/.test(headlessProof.stdout) &&
    fs.existsSync(path.join(headlessOut, 'index.html')));

  const unitySpecs = '003-unity';
  const unitySpecDir = path.join(tmp, 'specs', unitySpecs);
  fs.mkdirSync(unitySpecDir, { recursive: true });
  fs.writeFileSync(path.join(unitySpecDir, 'spec.md'), `## Success Criteria

- **SC-001**: 이동 방향이 유지된다.
- **SC-002**: 일시 정지 화면이 보인다.
- **SC-003**: 결과 화면이 표시된다.
`);
  const projectVersion = path.join(tmp, 'ProjectSettings', 'ProjectVersion.txt');
  fs.mkdirSync(path.dirname(projectVersion), { recursive: true });
  fs.writeFileSync(projectVersion, 'm_EditorVersion: 6000.3.18f1');
  const unityScaffold = node('tools/drive-scaffold.cjs', ['--id', 'unity-scene', '--specs', unitySpecs]);
  fs.unlinkSync(projectVersion);
  const unityDrive = path.join(tmp, 'verify', 'drives', 'drive-unity-scene.cjs');
  expect('Unity 프로젝트는 Playwright 없이 Unity drive 생성', unityScaffold.status === 0 &&
    /collectUnityEvidence/.test(fs.readFileSync(unityDrive, 'utf8')) &&
    !/loadChromium/.test(fs.readFileSync(unityDrive, 'utf8')));

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
  function unityProof(runId, result = 'Passed', capture = png, includeXml = true) {
    const input = path.join(tmp, 'verify-out', runId, 'unity');
    fs.mkdirSync(input, { recursive: true });
    if (includeXml) fs.writeFileSync(path.join(input, 'edit.xml'), `<test-run><test-suite>
      <test-suite type="TestFixture"><properties><property name="Category" value="SC-001" /></properties>
        <test-suite type="ParameterizedMethod"><properties><property name="Category" value="SC-003" /></properties>
          <test-case fullname="View.Score &amp; Summary" result="Passed"/>
        </test-suite>
        <test-case fullname="Move.Direction" result="${result}"/>
      </test-suite>
      <test-case fullname="Unrelated.SC_0010" result="Failed"/>
    </test-suite></test-run>`);
    if (!includeXml) fs.writeFileSync(path.join(input, 'SC-001-move.png'), png);
    if (capture) fs.writeFileSync(path.join(input, 'SC-002-pause.png'), capture);
    fs.writeFileSync(path.join(input, 'SC-003-score.png'), png);
    return node('tools/run-proof.cjs', ['--specs', unitySpecs, '--run-id', runId]);
  }

  const unityPass = unityProof('unity-pass');
  const unityOut = path.join(tmp, 'verify-out', 'unity-pass', 'unity-scene');
  const unityHtml = fs.readFileSync(path.join(unityOut, 'index.html'), 'utf8');
  expect('Unity NUnit 테스트와 PNG를 성공 기준별 HTML에 함께 표시',
    unityPass.status === 0 && /JUDGE PASS/.test(unityPass.stdout) &&
    /test\+screen/.test(unityHtml) && /View.Score &amp; Summary/.test(unityHtml) &&
    /src="SC-003-1.png"/.test(unityHtml));
  expect('Unity 상위 Category에 속한 테스트가 건너뛰어지면 증명 실패',
    unityProof('unity-skipped', 'Skipped').status === 1);
  expect('Unity에서 필요한 캡처가 빠지면 증명 실패',
    unityProof('unity-missing', 'Passed', null).status === 1);
  const pngOnly = unityProof('unity-png-only', 'Passed', png, false);
  expect('Unity 테스트 기준은 모든 PNG가 있어도 NUnit 테스트가 없으면 증명 실패',
    pngOnly.status === 1 && /JUDGE FAIL/.test(pngOnly.stderr));
  expect('Unity에서 IHDR 직후 잘린 PNG는 증명 실패',
    unityProof('unity-truncated', 'Passed', png.subarray(0, 34)).status === 1);
  const corruptPng = Buffer.from(png);
  corruptPng[41] ^= 1;
  expect('Unity에서 CRC가 맞지 않는 PNG는 증명 실패',
    unityProof('unity-invalid', 'Passed', corruptPng).status === 1);

  // 3. TODO 그대로 → FAIL
  writeResult([
    { sc: 'SC-001', via: 'screen', name: 'a', ok: false, todo: true, evidence: 'TODO' },
    { sc: 'SC-002', via: 'test', name: 'b', ok: false, todo: true, evidence: 'TODO' },
    { sc: 'SC-003', via: 'na', name: 'c', ok: true },
    { sc: 'SC-004', via: 'test', name: 'd', ok: false, todo: true, evidence: 'TODO' },
  ]);
  expect('TODO 상태 → FAIL', judge().status === 1);

  // 4. 채움 → PASS
  fs.writeFileSync(path.join(evDir, '02-saved.png'), '');
  const vitestReport = (status2) => JSON.stringify({
    testResults: [{ assertionResults: [
      { fullName: 'ui SC-001 저장됨 문구', status: 'passed' },
      { fullName: 'queue SC-002 두 번 보내도 한 줄', status: status2 },
      { fullName: 'fn SC-004 반환 문구', status: 'passed' },
    ] }],
  });
  fs.writeFileSync(vitestPath, vitestReport('passed'));
  const good = [
    { sc: 'SC-001', via: 'screen', name: 'a', ok: true, shots: ['02-saved.png'] },
    { sc: 'SC-001', via: 'test', name: 'a2', ok: true, testName: 'SC-001 저장됨 문구' },
    { sc: 'SC-002', via: 'test', name: 'b', ok: true, testName: 'SC-002 두 번 보내도 한 줄' },
    { sc: 'SC-003', via: 'na', name: 'c', ok: true },
    { sc: 'SC-004', via: 'test', name: 'd', ok: true, testName: 'SC-004 반환 문구' },
  ];
  writeResult(good);
  const okRun = judge();
  expect('채운 뒤 → PASS (SC-004 via:test 는 [화면 아님] 예외)', okRun.status === 0);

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

  // 화면 SC 를 test 로만 → FAIL (vitest 에 SC-001 통과 항목이 있어 다른 이유로는 실패하지 않음)
  writeResult(good.filter((c) => !(c.sc === 'SC-001' && c.via === 'screen')));
  const screenOnlyTest = judge();
  expect('깨기: 화면 SC 를 test 로만 → FAIL · «화면 SC» 안내', screenOnlyTest.status === 1 && /화면 SC/.test(screenOnlyTest.stderr + screenOnlyTest.stdout));
  expect('깨기: 화면 SC 실패는 SC-001 한 건뿐', (screenOnlyTest.stderr.match(/^ {2}- /gm) || []).length === 1);

  writeResult(good);
  fs.writeFileSync(vitestPath, vitestReport('failed'));
  expect('깨기: 테스트 실패 → FAIL', judge().status === 1);
  fs.rmSync(vitestPath);
  expect('깨기: 테스트 리포트 없음 → FAIL', judge().status === 1);

  // 문서의 절대경로 (교정: tasks 에 하네스 절대경로가 박혀 task 가 건너뛰어짐)
  const tasksPath = path.join(specDir, 'tasks.md');
  fs.writeFileSync(tasksPath, '- [ ] T001 `node /e/vibe-sdd-proof/tools/run-proof.cjs --specs 001-demo`\n- [ ] T002 `node C:\\Users\\me\\x.cjs`\n');
  expect('깨기: 문서에 절대경로 → PATHS FAIL', node('tools/check-paths.cjs', ['--specs', specs]).status === 1);
  fs.writeFileSync(tasksPath, '- [ ] T001 `node .specify/extensions/vibe/tools/run-proof.cjs --specs 001-demo`\n- [ ] T002 참고 https://example.com/a/b\n');
  expect('프로젝트 경로 · URL 만 → PATHS OK', node('tools/check-paths.cjs', ['--specs', specs]).status === 0);

  // 출시 전 검사 (교정: 브랜치마다 확장을 따로 설치해 PR 이 add/add 충돌)
  const g = (args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: tmp, encoding: 'utf8' });
  const ship = () => node('tools/ship-check.cjs', ['--base', 'main', '--no-fetch']);
  g(['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(tmp, 'app.txt'), 'a\n');
  g(['add', '-A']); g(['commit', '-q', '-m', 'init']);
  g(['checkout', '-q', '-b', 'feat']);
  fs.writeFileSync(path.join(tmp, 'feature.txt'), 'f\n');
  g(['add', '-A']); g(['commit', '-q', '-m', 'feat']);
  expect('출시: 깨끗한 브랜치 → SHIP OK', ship().status === 0);
  fs.mkdirSync(path.join(tmp, '.specify', 'extensions', 'vibe'), { recursive: true });
  fs.writeFileSync(path.join(tmp, '.specify', 'extensions', 'vibe', 'x.cjs'), '1\n');
  expect('깨기: 브랜치에서 확장 파일 바꿈 → SHIP FAIL', /확장/.test(ship().stderr));
  fs.rmSync(path.join(tmp, '.specify', 'extensions'), { recursive: true, force: true });

  const codexSkill = path.join(tmp, '.agents', 'skills', 'speckit-vibe-proof');
  fs.mkdirSync(codexSkill, { recursive: true });
  fs.writeFileSync(path.join(codexSkill, 'SKILL.md'), 'proof\n');
  expect('깨기: 브랜치에서 Codex 확장 스킬 바꿈 → SHIP FAIL', /확장/.test(ship().stderr));
  fs.rmSync(codexSkill, { recursive: true, force: true });

  // 검사 약화 (교정: 통과하려고 검사를 끄면 안 된다)
  fs.writeFileSync(path.join(tmp, 'feature.js'), '// eslint-disable-next-line no-unused-vars\nconst x = 1;\n');
  expect('깨기: eslint-disable 추가 → SHIP FAIL', /약하게/.test(ship().stderr));
  expect('개발자 확인 받음 → --allow-check-changes 로 SHIP OK',
    node('tools/ship-check.cjs', ['--base', 'main', '--no-fetch', '--allow-check-changes']).status === 0);
  fs.rmSync(path.join(tmp, 'feature.js'));
  fs.writeFileSync(path.join(tmp, 'eslint.config.js'), 'export default [];\n');
  expect('깨기: 검사 설정 파일 추가 → SHIP FAIL', /검사 설정 파일/.test(ship().stderr));
  fs.rmSync(path.join(tmp, 'eslint.config.js'));

  g(['checkout', '-q', 'main']);
  fs.writeFileSync(path.join(tmp, 'app.txt'), 'main\n');
  g(['commit', '-q', '-am', 'main change']);
  g(['checkout', '-q', 'feat']);
  fs.writeFileSync(path.join(tmp, 'app.txt'), 'feat\n');
  g(['commit', '-q', '-am', 'feat change']);
  expect('깨기: main 과 충돌 → SHIP FAIL', /충돌/.test(ship().stderr));

  // 공통 검사 (base 비교 없이 — base 비교는 worktree 가 필요해 수동 시험)
  const cfgPath = path.join(tmp, 'vibe.config.json');
  fs.writeFileSync(cfgPath, JSON.stringify({ checks: [{ name: 'pass', run: 'node -e "process.exit(0)"' }] }));
  const c1 = node('tools/run-checks.cjs', ['--no-baseline']);
  expect('공통 검사 통과 → exit 0 · ✅', c1.status === 0 && /✅ pass/.test(c1.stdout));
  fs.writeFileSync(cfgPath, JSON.stringify({ checks: [{ name: 'lint', run: 'node -e "process.exit(3)"' }] }));
  const c2 = node('tools/run-checks.cjs', ['--no-baseline']);
  expect('깨기: 공통 검사 실패 → exit 1 · ❌ 새 실패', c2.status === 1 && /❌ lint \(새 실패\)/.test(c2.stdout));
  fs.writeFileSync(cfgPath, JSON.stringify({ checks: 'node -e "process.exit(0)"' }));
  expect('checks 를 명령 한 줄로도 받음', node('tools/run-checks.cjs', ['--no-baseline']).status === 0);
  fs.writeFileSync(cfgPath, '{}');
  expect('checks 없음 → 통과 (설정 없음 표시)', /설정 없음/.test(node('tools/run-checks.cjs', ['--no-baseline']).stdout));

  // base 비교 판정 (#5) — 함수 단위
  const { compare, failedTests, envFailure } = require(path.join(PLUGIN, 'tools/run-checks.cjs'));
  const envFail = { ok: false, exit: 1, tail: "ModuleNotFoundError: No module named 'fastapi'" };
  expect('base 환경 탓 실패 감지 (모듈 없음)', envFailure(envFail) && envFailure({ ok: false, exit: 'timeout', tail: '' }));
  expect('코드 탓 실패는 환경 탓 아님', !envFailure({ ok: false, exit: 1, tail: 'assert 1 == 2' }));
  expect('깨기: base 환경 탓 → 새 실패 (비교 불가)', compare({ ok: false }, { ...envFail, envFail: true }).status === 'new');
  expect('깨기: base 에 없던 실패 테스트 → 새 실패',
    compare({ ok: false, failedTests: ['a', 'b'] }, { ok: false, failedTests: ['a'] }).status === 'new');
  expect('같은 테스트만 실패 → 기존 실패',
    compare({ ok: false, failedTests: ['a'] }, { ok: false, failedTests: ['a', 'c'] }).status === 'existing');
  expect('리포트 없으면 이름 단위 비교 불가 표시', /이름 단위 비교 불가/.test(compare({ ok: false }, { ok: false }).note));
  const junit = path.join(tmp, 'junit.xml');
  fs.writeFileSync(junit, '<testsuite><testcase classname="t" name="ok"/><testcase classname="t" name="bad"><failure>x</failure></testcase></testsuite>');
  const pyj = path.join(tmp, 'py.json');
  fs.writeFileSync(pyj, JSON.stringify({ tests: [{ nodeid: 'a::x', outcome: 'passed' }, { nodeid: 'a::y', outcome: 'failed' }] }));
  const vj = path.join(tmp, 'v.json');
  fs.writeFileSync(vj, JSON.stringify({ testResults: [{ name: '/x/s.test.ts', assertionResults: [{ fullName: 'f', status: 'failed' }, { fullName: 'g', status: 'passed' }] }] }));
  expect('실패 테스트 읽기: junit · pytest json · vitest json',
    failedTests(junit).join() === 't::bad' && failedTests(pyj).join() === 'a::y' && failedTests(vj).join() === 's.test.ts::f');

  // prepare 시간 제한 (#4) — 손자 프로세스까지 끝낸다
  const { runTimedSync } = require(path.join(PLUGIN, 'lib/run-timed.cjs'));
  const t0 = Date.now();
  const slow = runTimedSync(`"${process.execPath}" -e "setTimeout(()=>{},60000)"`, { timeoutSec: 1, stdio: 'ignore' });
  expect('깨기: prepare 시간 초과 → 멈추고 실패', slow.timedOut && Date.now() - t0 < 15000);
  expect('prepare 정상 종료 코드 전달', runTimedSync('node -e "process.exit(3)"', { timeoutSec: 30, stdio: 'ignore' }).status === 3);
  // 봉인 (낡은 증명 막기) — 임시 git + 가짜 gh, 네트워크 없이
  {
    const t2 = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-seal-'));
    try {
      const env2 = { ...process.env, VIBE_PROJECT_ROOT: t2 };
      const n2 = (script, args, extra = {}) => spawnSync(process.execPath, [path.join(PLUGIN, script), ...args], { env: { ...env2, ...extra }, encoding: 'utf8' });
      const g2 = (args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: t2, encoding: 'utf8' });
      const head2 = () => g2(['rev-parse', 'HEAD']).stdout.trim();
      fs.mkdirSync(path.join(t2, 'specs', specs), { recursive: true });
      fs.copyFileSync(path.join(specDir, 'spec.md'), path.join(t2, 'specs', specs, 'spec.md'));
      fs.writeFileSync(path.join(t2, 'vibe.config.json'), '{}');
      fs.writeFileSync(path.join(t2, '.gitignore'), 'verify-out/\n');
      fs.writeFileSync(path.join(t2, 'src.txt'), '1\n');
      fs.writeFileSync(path.join(t2, 'specs', 'INDEX.md'), '# index\n');
      n2('tools/drive-scaffold.cjs', ['--id', 'demo', '--specs', specs]);
      g2(['init', '-q', '-b', 'main']); g2(['add', '-A']); g2(['commit', '-q', '-m', 'init']);

      // 가짜 gh: repo view · pr comment · pr view
      const fakeGh = path.join(t2, '..', `fake-gh-${path.basename(t2)}.cjs`);
      const prFile = path.join(t2, '..', `pr-${path.basename(t2)}.json`);
      const commentFile = path.join(t2, '..', `comment-${path.basename(t2)}.md`);
      fs.writeFileSync(fakeGh, `const fs=require('fs');const a=process.argv.slice(2);
if(a[0]==='repo')console.log('o/r');
else if(a[0]==='pr'&&a[1]==='comment'){fs.copyFileSync(a[a.indexOf('--body-file')+1],process.env.FAKE_COMMENT);console.log('https://example.com/c/1');}
else if(a[0]==='pr'&&a[1]==='view')console.log(fs.readFileSync(process.env.FAKE_PR,'utf8'));
else process.exit(1);`);
      const fake = { VIBE_GH_JS: fakeGh, FAKE_PR: prFile, FAKE_COMMENT: commentFile };

      // publish-report: 결과 하나를 만들어 댓글로
      const out2 = path.join(t2, 'verify-out', 'r1', 'demo');
      fs.mkdirSync(out2, { recursive: true });
      fs.writeFileSync(path.join(out2, 'result.json'), JSON.stringify({ ok: true, sc: [], shots: [], checks: [] }));
      // 증명한 커밋 — run-proof 가 증명 직전에 seal.json 으로 남긴다 (여기서는 같은 모양으로 직접)
      const writeSeal = (head, dirty = []) => fs.writeFileSync(path.join(out2, 'seal.json'), JSON.stringify({ head, dirty, runId: 'r1' }));
      const noSealPub = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1'], fake);
      expect('깨기: 증명한 커밋(seal.json) 없음 → 댓글 거부 · 증명 다시', noSealPub.status === 1 && /seal\.json/.test(noSealPub.stderr) && !fs.existsSync(commentFile));
      writeSeal(head2(), ['M src.txt']);
      const dirtyProof = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1'], fake);
      expect('깨기: 증명할 때 이미 더러웠다 → 댓글 거부', dirtyProof.status === 1 && /증명할 때 커밋 안 된 변경/.test(dirtyProof.stderr));
      writeSeal(head2());
      fs.writeFileSync(path.join(t2, 'src.txt'), 'dirty\n');
      const dirtyPub = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1'], fake);
      expect('깨기: 더러운 트리 → 댓글 거부', dirtyPub.status === 1 && /커밋 안 된 변경/.test(dirtyPub.stderr) && !fs.existsSync(commentFile));
      g2(['checkout', '-q', '--', 'src.txt']);
      const pub = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1'], fake);
      const sealed = head2();
      const body = fs.existsSync(commentFile) ? fs.readFileSync(commentFile, 'utf8') : '';
      expect('깨끗한 트리 → 댓글 표식에 head 전체 SHA', pub.status === 0 && body.includes(`<!-- vibe-proof:${specs} head=${sealed} -->`));
      const humanHead = body.split('\n').filter((l) => l && !l.startsWith('|') && !l.startsWith('<!--')).slice(0, 2).join('\n');
      expect('댓글 머리말: 존댓말 · 가운뎃점 없음', /입니다|됐습니다/.test(humanHead) && !humanHead.includes('·'));

      // 봉인 기준 = 증명한 커밋 (댓글을 올리는 시점의 HEAD 가 아니다)
      fs.writeFileSync(path.join(t2, 'specs', 'INDEX.md'), '# index\n- 000\n');
      g2(['commit', '-q', '-am', 'index0']);
      fs.rmSync(commentFile, { force: true });
      const pubIdx = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1'], fake);
      const bodyIdx = fs.existsSync(commentFile) ? fs.readFileSync(commentFile, 'utf8') : '';
      expect('증명 뒤 INDEX.md 만 바뀜 → 댓글 OK · head= 는 증명한 커밋 (지금 HEAD 아님)', pubIdx.status === 0 && bodyIdx.includes(`head=${sealed} `) && !bodyIdx.includes(`head=${head2()}`));
      fs.writeFileSync(path.join(t2, 'src.txt'), 'changed after proof\n');
      g2(['commit', '-q', '-am', 'code after proof']);
      fs.rmSync(commentFile, { force: true });
      const pubStale = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1'], fake);
      expect('깨기: 증명 → 코드 수정 · 커밋 → 댓글 → 거부 · 증명 다시 알림', pubStale.status === 1 && /src\.txt/.test(pubStale.stderr) && /증명을 다시 돌려라/.test(pubStale.stderr) && !fs.existsSync(commentFile));
      const pubAllow = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1', '--allow-paths', 'specs/INDEX.md,src.txt'], fake);
      expect('허용 경로를 늘리면 댓글 OK (--allow-paths)', pubAllow.status === 0);
      // 이 아래 시험은 처음 모양(코드 한 번 더 바뀐 뒤)에서 이어 가므로 되돌린다
      g2(['reset', '-q', '--hard', sealed]);
      fs.rmSync(commentFile, { force: true });
      const pub2 = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1'], fake);
      expect('되돌린 뒤 다시 OK', pub2.status === 0);

      const verify = (comments, extra = []) => {
        fs.writeFileSync(prFile, JSON.stringify({ headRefOid: head2(), comments: comments.map((b) => ({ body: b })) }));
        return n2('tools/verify-seal.cjs', ['--pr', '1', '--json', ...extra], fake);
      };
      const code = (r) => { try { return JSON.parse(r.stdout).features[0].code; } catch { return `(${r.status}) ${r.stderr}`; } };
      const ok1 = verify([body]);
      expect('봉인 맞음 (같은 커밋) → OK · exit 0', ok1.status === 0 && code(ok1) === 'OK');

      fs.writeFileSync(path.join(t2, 'specs', 'INDEX.md'), '# index\n- 001\n');
      g2(['commit', '-q', '-am', 'index']);
      const ok2 = verify([body]);
      expect('INDEX.md 만 바뀐 커밋 → OK', ok2.status === 0 && code(ok2) === 'OK');

      fs.writeFileSync(path.join(t2, 'src.txt'), '2\n');
      g2(['commit', '-q', '-am', 'code']);
      const stale = verify([body]);
      expect('깨기: 허용 밖 파일이 바뀐 커밋 → STALE_HEAD · exit 1', stale.status === 1 && code(stale) === 'STALE_HEAD');
      expect('허용 경로를 늘리면 통과 (--allow-paths)', verify([body], ['--allow-paths', 'specs/INDEX.md,src.txt']).status === 0);

      const none = verify(['그냥 댓글']);
      expect('깨기: 표식 없음 → NO_MARKER', none.status === 1 && code(none) === 'NO_MARKER');
      const old = verify([`<!-- vibe-proof:${specs} -->\n### ✅ 증명 보고서`]);
      expect('깨기: head 없는 옛 표식 → NO_SEAL', old.status === 1 && code(old) === 'NO_SEAL');
      const newest = verify([`<!-- vibe-proof:${specs} head=${head2()} -->`, body]);
      expect('같은 기능 댓글이 여럿이면 마지막이 이긴다 (낡은 쪽 → STALE_HEAD)', code(newest) === 'STALE_HEAD');
      // publish-report 거부와 verify-seal 이 같은 규칙인지 — 같은 (증명 커밋, 허용 목록, 바뀐 파일) 에 같은 답
      const sealLib = require(path.join(PLUGIN, 'lib/seal.cjs'));
      const vs = require(path.join(PLUGIN, 'tools/verify-seal.cjs'));
      expect('허용 목록은 한 곳(lib/seal.cjs) — verify-seal 이 같은 함수 · 기본값을 쓴다', vs.pathAllowed === sealLib.pathAllowed && sealLib.DEFAULT_ALLOW.join() === 'specs/INDEX.md');
      expect('허용 경로 규칙: 파일 그대로 · 폴더(/ 로 끝남) 아래 전부',
        sealLib.pathAllowed('specs/INDEX.md') && !sealLib.pathAllowed('specs/INDEX.md.bak') && sealLib.pathAllowed('docs/a/b.md', ['docs/']) && !sealLib.pathAllowed('src/a.js', ['docs/']));
      g2(['reset', '-q', '--hard', sealed]);
      const parity = (headFile, content, extra) => {
        fs.writeFileSync(path.join(t2, headFile), content);
        g2(['add', '-A']); g2(['commit', '-q', '-m', 'p']);
        const pr0 = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1', ...extra], fake); const pubR = pr0.status === 0;
        const verR = verify([body], extra).status === 0;
        return [pubR, verR];
      };
      const p1 = parity('specs/INDEX.md', '# index\n- 7\n', []);
      const p2 = parity('src.txt', 'again\n', []);
      const p3 = parity('src.txt', 'again2\n', ['--allow-paths', 'src.txt,specs/INDEX.md']);
      expect('publish-report 와 verify-seal 이 같은 규칙: INDEX 만 → 둘 다 통과 · 코드 → 둘 다 거부 · 허용 늘림 → 둘 다 통과',
        p1.join() === 'true,true' && p2.join() === 'false,false' && p3.join() === 'true,true');
      fs.rmSync(prFile);
      expect('도구 오류(gh 읽기 실패) → exit 2', n2('tools/verify-seal.cjs', ['--pr', '1'], fake).status === 2);
      for (const f of [fakeGh, commentFile]) fs.rmSync(f, { force: true });
    } finally {
      fs.rmSync(t2, { recursive: true, force: true });
    }
  }

// 준비 명령 실패 → 판정 FAIL (run-proof 를 끝까지, 브라우저 없이)
{
  const t3 = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-prepare-'));
  try {
    const n3 = (script, args) => spawnSync(process.execPath, [path.join(PLUGIN, script), ...args], { cwd: t3, env: { ...process.env, VIBE_PROJECT_ROOT: t3 }, encoding: 'utf8' });
    const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(t3, rel)), { recursive: true }); fs.writeFileSync(path.join(t3, rel), text); };
    put('specs/002-prep/spec.md', '# prep\n\n## Success Criteria\n\n- **SC-001**: 운영팀이 주 1회 검토한다. [N/A: 운영 정책]\n\n## Assumptions\n');
    put('verify/features/prep.md', '<!-- vibe-auto-proof\nspecs: 002-prep\ndrive: verify/drives/drive-prep.cjs\n-->\n');
    put('verify/drives/drive-prep.cjs', `const fs=require('fs'),path=require('path');
const d=path.join(process.env.VIBE_PROJECT_ROOT,'verify-out',process.env.RUN_ID,'prep');fs.mkdirSync(d,{recursive:true});
fs.writeFileSync(path.join(d,'result.json'),JSON.stringify({ok:true,checks:[{sc:'SC-001',via:'na',name:'n',ok:true}]}));`);
    const proof = (runId, prepare) => {
      put('vibe.config.json', JSON.stringify({ proof: { prepare } }));
      return n3('tools/run-proof.cjs', ['--specs', '002-prep', '--run-id', runId]);
    };
    const good = proof('ok', ['node -e "process.exit(0)"']);
    expect('준비 명령 성공 → JUDGE PASS', good.status === 0 && /JUDGE PASS/.test(good.stdout));
    const bad = proof('bad', ['node -e "process.exit(1)"', 'node -e "process.exit(0)"']);
    expect('깨기: 준비 명령 실패 → JUDGE FAIL (PASS 줄 없음) · exit 1', bad.status === 1 && /JUDGE FAIL/.test(bad.stderr) && !/JUDGE PASS/.test(bad.stdout));
    expect('깨기: 실패한 준비 명령을 FAIL 이유로 보여 준다', /JUDGE FAIL\r?\n  - 준비 명령 실패 \(exit 1\): node -e "process\.exit\(1\)"/.test(bad.stderr));
    put('vibe.config.json', JSON.stringify({ checks: [{ name: 'lint', run: 'node -e "process.exit(3)"' }] }));
    const chk = n3('tools/run-proof.cjs', ['--specs', '002-prep', '--run-id', 'chk']);
    expect('깨기: 공통 검사 새 실패 → JUDGE FAIL (PASS 줄 없음) · exit 1', chk.status === 1 && /JUDGE FAIL/.test(chk.stderr) && !/JUDGE PASS/.test(chk.stdout));
    expect('깨기: 실패한 공통 검사를 FAIL 이유로 보여 준다', /JUDGE FAIL\r?\n  - 공통 검사 새 실패: lint \(exit 3\)/.test(chk.stderr));
    put('vibe.config.json', JSON.stringify({ checks: [{ name: 'lint', run: 'node -e "process.exit(0)"' }] }));
    const chkOk = n3('tools/run-proof.cjs', ['--specs', '002-prep', '--run-id', 'chkok']);
    expect('공통 검사 통과 → JUDGE PASS', chkOk.status === 0 && /JUDGE PASS/.test(chkOk.stdout));
    const comment = n3('tools/publish-report.cjs', ['--specs', '002-prep', '--run', 'bad', '--dry-run']);
    expect('깨기: 준비 명령이 실패한 증명의 댓글은 ❌ 와 이유', /### ❌ 증명 보고서/.test(comment.stdout) && /준비 명령 실패 \(exit 1\)/.test(comment.stdout) && !/0개가 아직 되지 않았습니다/.test(comment.stdout));
    const okComment = n3('tools/publish-report.cjs', ['--specs', '002-prep', '--run', 'ok', '--dry-run']);
    expect('준비 명령이 성공한 증명의 댓글은 ✅', /### ✅ 증명 보고서/.test(okComment.stdout));
  } finally {
    fs.rmSync(t3, { recursive: true, force: true });
  }
}

// 새로 생긴 말 (spec 관문) — 용어집과 대조 · 한 줄 더하기
{
  const { termsInSpec, checkTerms, addTerm } = require(path.join(PLUGIN, 'tools/terms.cjs'));
  const glossary = '# 용어집\n\n| 말 | 쉬운 풀이 | 코드 이름 |\n|---|---|---|\n| 허용 분 | 여유 시간 | `grace_min` |\n| 밀린 시간 | 마감에서 몇 분 지났는지 | `minutes_late` |\n\n## 다른 표\n\n| a | b |\n|---|---|\n| x | y |\n';
  const specText = '- **SC-001**: «밀린 시간» 이 보이고 «지난 분» 은 없다. 상태는 «놓침» 과 «밀린 시간» 둘이다.';
  const r = checkTerms(specText, glossary);
  expect('새 말: spec 의 «» 말 중 용어집 첫 칸에 없는 것만', termsInSpec(specText).length === 3 && r.fresh.join() === '지난 분,놓침' && r.known.join() === '밀린 시간');
  const a1 = addTerm(glossary, { term: '놓침', easy: '다음 칸 마감까지 지나 다시 잴 수 없는 빈 칸', code: 'missed' });
  expect('확정된 말 → 용어집 첫 표 끝에 한 줄 (다른 표는 그대로)', a1.added && a1.text.includes('| 밀린 시간 | 마감에서 몇 분 지났는지 | `minutes_late` |\n| 놓침 | 다음 칸 마감까지 지나 다시 잴 수 없는 빈 칸 | missed |\n') && a1.text.includes('| x | y |'));
  expect('더한 말은 다음 대조에서 새 말이 아니다', checkTerms(specText, a1.text).fresh.join() === '지난 분');
  expect('이미 있는 말은 건드리지 않는다', !addTerm(glossary, { term: '허용 분', easy: '다른 풀이' }).added);
  expect('표에 | 가 든 풀이도 깨지지 않는다', cellsOk(addTerm(glossary, { term: 'q', easy: 'a|b' }).text));
  function cellsOk(t) { return t.includes('a\x5c|b'); }
  const crlf = addTerm(glossary.replace(/\n/g, '\r\n'), { term: 'z', easy: '풀이' }).text;
  expect('CRLF 용어집은 CRLF 로 유지', !/[^\r]\n/.test(crlf));
  // CLI: 용어집 없으면 건너뜀 · 있으면 대조 · 더하기
  const termsTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-terms-'));
  try {
    fs.mkdirSync(path.join(termsTmp, 'specs', '001-x'), { recursive: true });
    fs.writeFileSync(path.join(termsTmp, 'vibe.config.json'), '{}');
    fs.writeFileSync(path.join(termsTmp, 'specs', '001-x', 'spec.md'), specText);
    const te = { ...process.env, VIBE_PROJECT_ROOT: termsTmp };
    const tn = (args) => spawnSync(process.execPath, [path.join(PLUGIN, 'tools/terms.cjs'), ...args], { env: te, encoding: 'utf8' });
    const none = tn(['check', '--specs', '001-x']);
    expect('용어집 없음 → 건너뜀 · exit 0', none.status === 0 && /건너뜀/.test(none.stdout));
    fs.mkdirSync(path.join(termsTmp, 'docs'));
    fs.writeFileSync(path.join(termsTmp, 'docs', 'glossary.md'), glossary);
    const chk = tn(['check', '--specs', '001-x']);
    expect('용어집 있음 → 새 말 목록', chk.status === 0 && /«지난 분», «놓침»/.test(chk.stdout));
    const add = tn(['add', '--term', '지난 분', '--easy', '고르기 전의 말', '--code', 'x']);
    expect('add → 용어집 파일에 한 줄', add.status === 0 && fs.readFileSync(path.join(termsTmp, 'docs', 'glossary.md'), 'utf8').includes('| 지난 분 | 고르기 전의 말 | x |'));
  } finally {
    fs.rmSync(termsTmp, { recursive: true, force: true });
  }
}
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

// 플러그인 훅(자동 트리거)도 같은 자리에서 본다 — CI 단계를 하나 더 두지 않는다.
// 설치된 확장(.specify/extensions/vibe)에는 hooks/ 가 없으므로 그때는 건너뛴다.
const hookTest = path.resolve(__dirname, '../../hooks/user-prompt-submit.test.cjs');
if (fs.existsSync(hookTest)) {
  const res = spawnSync(process.execPath, [hookTest], { encoding: 'utf8' });
  expect('플러그인 훅 self-test (hooks/user-prompt-submit.cjs)', res.status === 0);
  if (res.status !== 0) {
    for (const line of String(res.stdout || '').split('\n')) if (line.startsWith('FAIL')) console.log(`     ${line}`);
  }
}

console.log(failed ? `self-test FAIL ${failed}건` : 'self-test ok');
process.exit(failed ? 1 : 0);
