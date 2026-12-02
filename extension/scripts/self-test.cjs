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
      fs.writeFileSync(path.join(t2, 'src.txt'), 'dirty\n');
      const dirtyPub = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1'], fake);
      expect('깨기: 더러운 트리 → 댓글 거부', dirtyPub.status === 1 && /커밋 안 된 변경/.test(dirtyPub.stderr) && !fs.existsSync(commentFile));
      g2(['checkout', '-q', '--', 'src.txt']);
      const pub = n2('tools/publish-report.cjs', ['--specs', specs, '--run', 'r1'], fake);
      const sealed = head2();
      const body = fs.existsSync(commentFile) ? fs.readFileSync(commentFile, 'utf8') : '';
      expect('깨끗한 트리 → 댓글 표식에 head 전체 SHA', pub.status === 0 && body.includes(`<!-- vibe-proof:${specs} head=${sealed} -->`));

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
      fs.rmSync(prFile);
      expect('도구 오류(gh 읽기 실패) → exit 2', n2('tools/verify-seal.cjs', ['--pr', '1'], fake).status === 2);
      for (const f of [fakeGh, commentFile]) fs.rmSync(f, { force: true });
    } finally {
      fs.rmSync(t2, { recursive: true, force: true });
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(failed ? `self-test FAIL ${failed}건` : 'self-test ok');
process.exit(failed ? 1 : 0);
