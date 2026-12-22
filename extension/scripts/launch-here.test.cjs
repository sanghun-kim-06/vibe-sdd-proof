// bootstrap launch --here (앱이 만든 worktree 를 그대로 쓰기) — node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
delete env.VIBE_PROJECT_ROOT;
const real = (p) => fs.realpathSync.native(p).toLowerCase();

function setup(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-here-test-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim();
  const origin = path.join(tmp, 'origin.git');
  const repo = path.join(tmp, 'repo');
  git(tmp, 'init', '-q', '--bare', '-b', 'main', origin);
  git(tmp, 'init', '-q', '-b', 'main', repo);
  // worktree.enabled 가 꺼진 프로젝트에서도 --here 는 된다
  fs.writeFileSync(path.join(repo, 'vibe.config.json'), JSON.stringify({ stateDir: path.join(tmp, 'state'), worktree: { enabled: false, setup: 'node -e "require(\'fs\').writeFileSync(\'installed.txt\',\'\')"' } }));
  fs.writeFileSync(path.join(repo, '.gitignore'), 'installed.txt\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'init');
  git(repo, 'remote', 'add', 'origin', origin);
  git(repo, 'push', '-q', '-u', 'origin', 'main');
  const app = path.join(tmp, 'app');
  git(repo, 'worktree', 'add', '-q', '--detach', app);
  const launch = (cwd, n, ...more) => spawnSync(process.execPath, [path.join(__dirname, 'bootstrap.cjs'), 'launch', '--number', String(n), '--slug', 'demo', '--here', ...more], { cwd, env, encoding: 'utf8' });
  return { tmp, repo, app, git, launch };
}

test('앱 worktree 에 기능 브랜치를 만들고 준비한다', (t) => {
  const { repo, app, git, launch } = setup(t);
  // 앱이 옛 커밋에서 시작했어도 최신 base 에서 시작한다
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'newer');
  git(repo, 'push', '-q');
  const r = launch(app, 7);
  assert.equal(r.status, 0, r.stderr);
  const state = JSON.parse(r.stdout.trim().split('\n').pop());
  assert.equal(real(state.worktree), real(app));
  assert.equal(git(app, 'branch', '--show-current'), 'plan/007-demo');
  assert.equal(git(app, 'rev-parse', 'HEAD'), git(repo, 'rev-parse', 'main'));
  assert.ok(fs.existsSync(path.join(app, 'installed.txt')));
  assert.equal(git(repo, 'worktree', 'list').split('\n').length, 2);

  const again = launch(app, 8);
  assert.equal(again.status, 1);
  assert.match(again.stderr, /기능 007 이 쓰고 있다/);
});

test('원본 폴더 · 변경 · 따로 있는 커밋이면 멈추고 그대로 둔다', (t) => {
  const { repo, app, git, launch } = setup(t);
  assert.match(launch(repo, 7).stderr, /원본 폴더다/);
  assert.equal(git(repo, 'branch', '--show-current'), 'main');

  fs.writeFileSync(path.join(app, 'work.txt'), 'mine');
  assert.match(launch(app, 7).stderr, /커밋 안 한 변경/);
  assert.equal(fs.readFileSync(path.join(app, 'work.txt'), 'utf8'), 'mine');

  git(app, 'add', '-A');
  git(app, 'commit', '-q', '-m', 'mine');
  const head = git(app, 'rev-parse', 'HEAD');
  assert.match(launch(app, 7).stderr, /없는 커밋이 1개/);
  assert.equal(git(app, 'rev-parse', 'HEAD'), head);
  assert.equal(git(repo, 'branch', '--list', 'plan/*'), '');
});
