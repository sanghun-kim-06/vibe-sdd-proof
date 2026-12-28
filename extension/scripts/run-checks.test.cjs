// 공통 검사의 base 비교 캐시 (tools/run-checks.cjs) — node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
// 사용자의 진짜 ~/.vibe-sdd-proof 를 건드리지 않는다
process.env.VIBE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-home-'));
process.on('exit', () => fs.rmSync(process.env.VIBE_HOME, { recursive: true, force: true }));
const { execFileSync, spawnSync } = require('node:child_process');

const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
delete env.VIBE_PROJECT_ROOT;
const CLI = path.join(__dirname, '..', 'tools', 'run-checks.cjs');
// fails/ 의 파일 하나가 실패 테스트 하나. 결과는 cwd 의 report.xml 에 남긴다
const CHECK = `const fs = require('fs');
const names = fs.readdirSync(require('path').join(__dirname, 'fails'));
fs.writeFileSync('report.xml', '<testsuite>' + names.map((n) => '<testcase name="' + n + '"><failure/></testcase>').join('') + '</testsuite>');
process.exit(names.length ? 1 : 0);
`;
const CHECK_A = { name: 'unit', run: 'node check.cjs' };

/** base(main)에 실패 테스트 old, 기능 브랜치에 new 하나 더 */
function setup(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-checks-test-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const repo = path.join(tmp, 'repo');
  const git = (...a) => execFileSync('git', a, { cwd: repo, env, encoding: 'utf8', stdio: 'pipe' });
  const put = (rel, text) => { const p = path.join(repo, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
  const config = (checks, worktreeSetup = '') => put('vibe.config.json', JSON.stringify({ stateDir: path.join(tmp, 'state'), checks, worktree: { base: 'main', setup: worktreeSetup } }));
  fs.mkdirSync(repo);
  git('init', '-q', '-b', 'main');
  put('check.cjs', CHECK);
  put('sub/check.cjs', "require('../check.cjs');\n");
  put('fails/old', '');
  config([CHECK_A]);
  git('add', '-A'); git('commit', '-q', '-m', 'init');
  git('checkout', '-q', '-b', 'feat');
  put('fails/new', '');
  git('add', '-A'); git('commit', '-q', '-m', 'feat');
  const run = () => {
    const r = spawnSync(process.execPath, [CLI, '--json'], { cwd: repo, env, encoding: 'utf8' });
    assert.ok(r.status === 0 || r.status === 1, r.stdout + r.stderr);
    const res = JSON.parse(r.stdout);
    assert.ok(res.base && !res.base.error, r.stdout);
    return { status: r.status, ...res };
  };
  return { config, run };
}

test('report 를 추가하면 옛 캐시를 쓰지 않고 새 실패를 잡는다', (t) => {
  const s = setup(t);
  assert.equal(s.run().status, 0, '이름 단위 비교가 없으면 기존 실패');
  s.config([{ ...CHECK_A, report: 'report.xml' }]);
  const r = s.run();
  assert.equal(r.status, 1);
  assert.equal(r.results[0].status, 'new');
  assert.deepEqual(r.results[0].newTests, ['new']);
});

test('설정이 같으면 캐시를 쓰고, 바뀌면 쓰지 않는다', (t) => {
  const s = setup(t);
  assert.equal(s.run().base.cached, false);
  assert.equal(s.run().base.cached, true);
  const changes = {
    run: [[{ ...CHECK_A, run: 'node check.cjs x' }]],
    cwd: [[{ ...CHECK_A, cwd: 'sub' }]],
    timeoutSec: [[{ ...CHECK_A, timeoutSec: 100 }]],
    '둘째 검사 추가': [[CHECK_A, { name: 'lint', run: 'node check.cjs' }]],
    'worktree.setup': [[CHECK_A], 'node --version'],
  };
  for (const [what, args] of Object.entries(changes)) {
    s.config(...args);
    assert.equal(s.run().base.cached, false, what);
  }
});
