// 검증 장치 잠그기 (lib/lock.cjs) — node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
delete env.VIBE_PROJECT_ROOT;
delete env.BASE;
const TOOLS = path.join(__dirname, '..', 'tools');
const SPEC = `# demo

## Requirements

- **FR-001**: 합계를 낸다

## Success Criteria

- **SC-001**: 1 과 2 를 더하면 3 이다
- **SC-002**: 운영팀이 검토한다 [N/A: 운영 정책]
`;
const TEST = "test('SC-001', () => {\n  expect(add(1, 2)).toBe(3);\n});\n";

/** origin/main 이 있는 저장소에서 feat 브랜치로 시작. originHead=false 면 origin/HEAD 없음 */
function setup(t, { originHead = true, config = { checks: 'npm test' } } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-lock-test-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const repo = path.join(tmp, 'repo');
  const origin = path.join(tmp, 'origin.git');
  const git = (...a) => execFileSync('git', a, { cwd: fs.existsSync(repo) ? repo : tmp, env, encoding: 'utf8', stdio: 'pipe' }).trim();
  const put = (rel, text) => { const p = path.join(repo, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof text === 'string' ? text : JSON.stringify(text)); };
  git('init', '-q', '--bare', '-b', 'main', origin);
  git('init', '-q', '-b', 'main', repo);
  git('config', 'core.autocrlf', 'false');
  put('vibe.config.json', config);
  put('tests/a.test.js', TEST);
  put('specs/001-old/spec.md', SPEC);
  put('.gitignore', 'verify-out/\n');
  git('add', '-A'); git('commit', '-q', '-m', 'init');
  git('remote', 'add', 'origin', origin);
  git('push', '-q', '-u', 'origin', 'main');
  if (originHead) git('remote', 'set-head', 'origin', 'main');
  else spawnSync('git', ['symbolic-ref', '-d', 'refs/remotes/origin/HEAD'], { cwd: repo, env });
  git('checkout', '-q', '-b', 'feat');
  const run = (tool, ...a) => { const r = spawnSync(process.execPath, [path.join(TOOLS, tool), ...a], { cwd: repo, env, encoding: 'utf8' }); return { status: r.status, out: r.stdout + r.stderr }; };
  return { repo, git, put, lock: (...a) => run('lock.cjs', ...a), ship: (...a) => run('ship-check.cjs', '--no-fetch', ...a), proof: (...a) => run('run-proof.cjs', ...a) };
}

/** 브라우저 없이 끝까지 도는 새 기능 002-new */
function feature(s) {
  s.put('specs/002-new/spec.md', SPEC);
  s.put('verify/features/new.md', '<!-- vibe-auto-proof\nspecs: 002-new\ndrive: verify/drives/drive-new.cjs\n-->\n');
  s.put('verify/drives/drive-new.cjs', `const fs=require('fs'),path=require('path');
const d=path.join(process.env.VIBE_PROJECT_ROOT,'verify-out',process.env.RUN_ID,'new');fs.mkdirSync(d,{recursive:true});
fs.writeFileSync(path.join(d,'../../sc-pytest.json'),JSON.stringify({tests:[{nodeid:'test_SC001',outcome:'passed'}]}));
fs.writeFileSync(path.join(d,'index.html'),'<h2>Success Criteria</h2>');
fs.writeFileSync(path.join(d,'result.json'),JSON.stringify({ok:true,checks:[{sc:'SC-001',via:'test',name:'n',ok:true},{sc:'SC-002',via:'na',name:'n',ok:true}]}));`);
}
const proofArgs = (id) => ['--specs', '002-new', '--run-id', id, '--no-checks'];

test('검사 명령과 기대값을 바꾸면 출시가 막히고 전후가 보인다', (t) => {
  const s = setup(t);
  assert.equal(s.ship().status, 0, s.ship().out);
  s.put('vibe.config.json', { checks: 'exit 0' });
  s.put('tests/a.test.js', TEST.replace('toBe(3)', 'toBe(4)'));
  const r = s.ship('--allow-check-changes');
  assert.equal(r.status, 1);
  assert.match(r.out, /config:checks[\s\S]*npm test[\s\S]*exit 0/);
  assert.match(r.out, /test:tests\/a\.test\.js[\s\S]*toBe\(3\)[\s\S]*toBe\(4\)/);
  s.git('commit', '-qam', 'x');
  assert.equal(s.ship().status, 1, '커밋해도 걸린다');
});

test('기준 브랜치를 자기 브랜치로 바꿔도 걸린다', (t) => {
  for (const originHead of [true, false]) {
    const s = setup(t, { originHead });
    // origin/HEAD 가 없으면 원본 저장소 폴더의 설정을 본다 — 기능은 worktree 에서
    const wt = path.join(path.dirname(s.repo), 'wt');
    s.git('worktree', 'add', '-q', '-b', 'work', wt);
    fs.writeFileSync(path.join(wt, 'vibe.config.json'), JSON.stringify({ checks: 'exit 0', worktree: { base: 'work' } }));
    execFileSync('git', ['commit', '-qam', 'x'], { cwd: wt, env });
    const r = spawnSync(process.execPath, [path.join(TOOLS, 'lock.cjs'), 'check'], { cwd: wt, env, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /config:checks/);
    assert.match(r.stdout, /config:worktree\.base/);
  }
});

test('승인한 항목만 지나가고, 또 고치면 다시 걸린다', (t) => {
  const s = setup(t);
  s.put('vibe.config.json', { checks: 'exit 0' });
  s.put('tests/a.test.js', TEST.replace('toBe(3)', 'toBe(4)'));
  const ok = s.lock('approve', '--specs', '001-old', '--id', 'test:tests/a.test.js', '--reason', '배송비 포함');
  assert.equal(ok.status, 0, ok.out);
  let r = s.lock('check');
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.out, /test:tests/);
  assert.match(r.out, /config:checks/);
  s.put('vibe.config.json', { checks: 'npm test' });
  r = s.ship();
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /개발자 확인 필요[\s\S]*배송비 포함/);
  s.put('tests/a.test.js', TEST.replace('toBe(3)', 'toBe(5)'));
  assert.equal(s.lock('check').status, 1);
  assert.equal(s.lock('approve', '--specs', '001-old', '--id', 'test:tests/a.test.js').status, 2, '이유가 있어야 한다');
});

test('새 스펙은 승인 기록이 있어야 증명된다', (t) => {
  const s = setup(t);
  feature(s);
  let r = s.proof(...proofArgs('a'));
  assert.equal(r.status, 1);
  assert.match(r.out, /JUDGE FAIL[\s\S]*승인 기록이 없다/);
  assert.equal(s.lock('approve', '--specs', '002-new', '--gate', 'spec').status, 0);
  r = s.proof(...proofArgs('b'));
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /JUDGE PASS/);
  assert.equal(s.ship().status, 0, s.ship().out);
});

test('승인 뒤 스펙을 고치면 JUDGE FAIL, 다시 승인하면 앞 기록이 남는다', (t) => {
  const s = setup(t);
  feature(s);
  s.lock('approve', '--specs', '002-new', '--gate', 'spec');
  for (const [name, text] of [
    ['문장 수정', SPEC.replace('더하면 3', '더하면 4')],
    ['SC 삭제', SPEC.replace(/- \*\*SC-001.*\n/, '')],
    ['N/A 붙임', SPEC.replace('3 이다', '3 이다 [N/A: 어려움]')],
    ['FR 수정', SPEC.replace('합계를 낸다', '합계를 안 낸다')],
    ['SC 추가', `${SPEC}- **SC-003**: 새 것\n`],
    ['앞에 가짜 절 추가', SPEC.replace('# demo\n', '# demo\n\n## Success Criteria\n\n- **SC-001**: 아무거나\n')],
  ]) {
    s.put('specs/002-new/spec.md', text);
    const r = s.proof(...proofArgs('x'));
    assert.equal(r.status, 1, name);
    assert.match(r.out, /JUDGE FAIL[\s\S]*승인한 문장과 다르다/, name);
    assert.doesNotMatch(r.out, /JUDGE PASS/, name);
  }
  s.put('specs/002-new/spec.md', SPEC.replace('더하면 3', '더하면 4'));
  s.lock('approve', '--specs', '002-new', '--gate', 'spec');
  assert.equal(s.proof(...proofArgs('y')).status, 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(s.repo, 'specs/002-new/approval.json'), 'utf8')).gates.length, 2);
});

test('기존 테스트 기대값은 증명 때 표시만 하고 보고서에 남긴다', (t) => {
  const s = setup(t);
  feature(s);
  s.lock('approve', '--specs', '002-new', '--gate', 'spec');
  s.put('tests/a.test.js', TEST.replace('toBe(3)', () => "toBe('$&<b>')"));
  const r = s.proof(...proofArgs('n'));
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /출시 전에 승인 필요/);
  const html = fs.readFileSync(path.join(s.repo, 'verify-out/n/new/index.html'), 'utf8');
  assert.match(html, /채점 기준 변경/);
  assert.ok(html.includes("toBe('$&amp;&lt;b>')"));
  assert.equal(s.ship().status, 1);
});

test('다른 기능의 스펙과 기존 테스트 삭제, 잠근 파일을 잡는다', (t) => {
  const s = setup(t, { config: { lock: { paths: ['tests/helper.sh', 'guard/'] } } });
  s.put('specs/001-old/spec.md', SPEC.replace('더하면 3', '더하면 4'));
  fs.rmSync(path.join(s.repo, 'tests/a.test.js'));
  s.put('guard/new.sh', 'exit 0\n');
  const r = s.ship();
  assert.match(r.out, /spec:001-old/);
  assert.match(r.out, /테스트 파일 삭제/);
  assert.match(r.out, /path:guard\/new\.sh/);
});

test('괜찮은 변경은 걸리지 않는다', (t) => {
  const s = setup(t);
  s.put('vibe.config.json', { checks: 'npm test', models: { budget: 'large' }, checksBaseline: true });
  s.put('tests/new.test.js', TEST);
  s.put('tests/a.test.js', `${TEST}${TEST.replace('SC-001', 'more')}`);
  s.put('specs/001-old/spec.md', SPEC.replace(/\n/g, '\r\n'));
  const r = s.lock('check');
  assert.equal(r.status, 0, r.out);
  s.git('mv', '-f', 'tests/a.test.js', 'tests/b.test.js');
  assert.equal(s.lock('check').status, 0, '이름만 바꿈');
});

test('확인하지 못하면 통과로 보고하지 않는다', (t) => {
  const s = setup(t);
  s.put('specs/001-old/approval.json', '{ 깨짐');
  assert.equal(s.lock('check', '--specs', '001-old').status, 2);
  assert.equal(s.ship().status, 1);
  fs.rmSync(path.join(s.repo, 'specs/001-old/approval.json'));
  s.git('update-ref', '-d', 'refs/remotes/origin/main');
  s.git('symbolic-ref', '-d', 'refs/remotes/origin/HEAD');
  const r = s.lock('check');
  assert.equal(r.status, 2);
  assert.match(r.out, /기준 브랜치를 정하지 못했다/);
});
