// Gitea 연결부 — 가짜 Gitea 서버로 확인한다 (바깥 네트워크 · 저장된 로그인을 쓰지 않는다).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { parseRemote } = require('../lib/gh.cjs');

const TOOL = path.join(__dirname, '..', 'tools', 'gh.cjs');
const CI = path.join(__dirname, '..', 'tools', 'ci-status.cjs');
const PASS = 'secret-pass-1234';

async function setup(t, routes = {}, { login = true, version } = {}) {
  const calls = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
      const url = req.url.replace(/^\/api\/v1/, '');
      const body = raw ? JSON.parse(raw) : undefined;
      calls.push({ method: req.method, url, body, auth: req.headers.authorization });
      const send = (status, json) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(json === undefined ? '' : JSON.stringify(json)); };
      if (url === '/version') return version ? send(...version) : send(403, { message: 'Only signed in user is allowed to call APIs.' });
      const key = `${req.method} ${url.split('?')[0]}`;
      const hit = routes[key];
      if (!hit) return send(404, { message: `없는 길 ${key}` });
      return send(...(typeof hit === 'function' ? hit({ body, page: Number(new URL(req.url, 'http://x').searchParams.get('page') || 1) }) : [200, hit]));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-gitea-'));
  t.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const host = `127.0.0.1:${server.address().port}`;
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8' });
  git('init', '-q', '-b', 'feat/x');
  git('remote', 'add', 'origin', `http://${login ? `me:${PASS}@` : ''}${host}/team/app.git`);
  fs.writeFileSync(path.join(dir, 'vibe.config.json'), '{}');
  fs.writeFileSync(path.join(dir, 'body.md'), '본문\n');
  const env = { ...process.env, GIT_CONFIG_GLOBAL: path.join(dir, 'none'), GIT_CONFIG_NOSYSTEM: '1' };
  delete env.VIBE_GH_JS;
  delete env.VIBE_PROJECT_ROOT;
  const run = (args, tool = TOOL) => new Promise((resolve) => {
    const p = spawn(process.execPath, [tool, ...args], { cwd: dir, env });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (status) => {
      assert.ok(!`${out}${err}`.includes(PASS), '비밀번호가 출력됐다');
      resolve({ status, out: out.trim(), err: err.trim() });
    });
  });
  return { base: `http://${host}`, calls, run, git, dir, env };
}

const pr = (over = {}) => ({ number: 7, state: 'open', merged: false, mergeable: true, title: 't', body: 'b', base: { ref: 'main' }, head: { ref: 'feat/x', sha: 'abc1234', repo: { full_name: 'team/app' } }, ...over });
const LIST = 'GET /repos/team/app/pulls';
const ONE = 'GET /repos/team/app/pulls/7';
const paged = (all) => ({ page }) => [200, all.slice((page - 1) * 50, page * 50)];

test('원격 주소 읽기', () => {
  const pick = (u) => { const r = parseRemote(u); return r && [r.http, r.base, r.repo]; };
  assert.deepStrictEqual(pick('http://a:b@10.0.0.2:3000/team/app.git'), [true, 'http://10.0.0.2:3000', 'team/app']);
  assert.deepStrictEqual(pick('https://git.example.com/gitea/team/app'), [true, 'https://git.example.com/gitea', 'team/app']);
  assert.deepStrictEqual(pick('git@git.example.com:team/app.git'), [false, 'https://git.example.com', 'team/app']);
  assert.deepStrictEqual(pick('ssh://git@git.example.com:2222/team/app.git'), [false, 'https://git.example.com', 'team/app']);
  assert.strictEqual(parseRemote('C:/repos/app.git'), null);
  assert.strictEqual(parseRemote('../app.git'), null);
  assert.strictEqual(parseRemote(''), null);
});

test('PR 을 만들고 주소를 준다', async (t) => {
  const s = await setup(t, { 'POST /repos/team/app/pulls': () => [201, pr()] });
  const r = await s.run(['pr', 'create', '--base', 'origin/main', '--head', 'feat/x', '--title', '제목 "하나"', '--body-file', 'body.md']);
  assert.deepStrictEqual([r.status, r.out], [0, `${s.base}/team/app/pulls/7`], r.err);
  const c = s.calls.at(-1);
  assert.deepStrictEqual(c.body, { base: 'main', head: 'feat/x', title: '제목 "하나"', body: '본문\n' });
  assert.strictEqual(c.auth, `Basic ${Buffer.from(`me:${PASS}`).toString('base64')}`);
});

const CREATE = ['pr', 'create', '--base', 'origin/main', '--head', 'feat/x', '--title', 't', '--body-file', 'body.md'];
const POST = 'POST /repos/team/app/pulls';
const conflict = () => [409, { message: 'pull request already exists for these targets' }];
const otherBase = pr({ number: 8, base: { ref: 'dev' } });
const fork = pr({ number: 9, head: { ref: 'feat/x', sha: 'f', repo: { full_name: 'fork/app' } } });

test('PR 이 이미 있으면(409) 그 주소를 준다 — 둘째 쪽까지', async (t) => {
  const others = Array.from({ length: 50 }, (_, i) => (i % 2 ? otherBase : fork));
  const s = await setup(t, { [POST]: conflict, [LIST]: paged([...others, pr({ head: { ref: 'feat/x', sha: 'a', repo: { full_name: 'Team/App' } } })]) });
  const r = await s.run(CREATE);
  assert.deepStrictEqual([r.status, r.out, r.err], [0, `${s.base}/team/app/pulls/7`, '이미 있는 PR 이다. 제목과 본문은 바꾸지 않았다']);
});

test('409 인데 base 가 다르거나 포크의 PR 뿐이면 409 오류', async (t) => {
  const s = await setup(t, { [POST]: conflict, [LIST]: paged([otherBase, fork]) });
  const r = await s.run(CREATE);
  assert.deepStrictEqual([r.status, r.out], [1, '']);
  assert.match(r.err, /POST .*\(409\): pull request already exists/);
});

test('409 가 아닌 오류는 목록을 조회하지 않고 실패한다', async (t) => {
  const s = await setup(t, { [POST]: () => [422, { message: 'x' }], [LIST]: paged([pr()]) });
  const r = await s.run(CREATE);
  assert.deepStrictEqual([r.status, r.out], [1, '']);
  assert.match(r.err, /\(422\)/);
  assert.ok(!s.calls.some((c) => c.method === 'GET' && c.url.startsWith('/repos/')));
});

test('지금 브랜치의 PR 을 찾는다 — 포크의 같은 이름과 둘째 쪽까지', async (t) => {
  const others = Array.from({ length: 50 }, (_, i) => pr({ number: 100 + i, head: { ref: 'feat/x', sha: 'f', repo: { full_name: 'fork/app' } } }));
  const s = await setup(t, { [LIST]: paged([...others, pr()]), 'GET /repos/team/app/issues/7/comments': [{ body: '하나', id: 1 }] });
  const r = await s.run(['pr', 'view', '--json', 'url,state,headRefOid,comments,mergeable']);
  assert.deepStrictEqual(JSON.parse(r.out), { url: `${s.base}/team/app/pulls/7`, state: 'OPEN', headRefOid: 'abc1234', comments: [{ body: '하나' }], mergeable: 'MERGEABLE' });
});

test('열린 PR 이 없으면 실패', async (t) => {
  const s = await setup(t, { [LIST]: paged([]) });
  const r = await s.run(['pr', 'view']);
  assert.strictEqual(r.status, 1);
  assert.match(r.err, /no pull requests found/);
});

test('충돌 검사가 끝날 때까지 기다린다', async (t) => {
  let n = 0;
  const s = await setup(t, { [ONE]: () => [200, pr({ mergeable: (n += 1) > 2 })] });
  assert.strictEqual(JSON.parse((await s.run(['pr', 'view', '7', '--json', 'mergeable'])).out).mergeable, 'MERGEABLE');
});

// 증명한 커밋 → 그 뒤에 바꾼 파일. 머지 전 확인이 git 으로 비교하므로 진짜 커밋을 만든다
function commit(git, dir, file) {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.appendFileSync(path.join(dir, file), 'x\n');
  git('add', '--', file);
  git('-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=none', 'commit', '-qm', file);
  return git('rev-parse', 'HEAD').stdout.trim();
}
const proof = (sha) => [{ id: 1, body: `<!-- vibe-proof:001-a head=${sha} -->` }];
const headPr = (sha) => pr({ head: { ref: 'feat/x', sha, repo: { full_name: 'team/app' } } });
const posts = (s) => s.calls.filter((c) => c.method === 'POST' && c.url.endsWith('/merge'));

async function mergeSetup(t, { after, marker = true, heads, merge = () => [200] } = {}) {
  const state = {};
  let reads = 0;
  const s = await setup(t, {
    [ONE]: () => [200, headPr(heads ? heads(state, (reads += 1)) : state.head)],
    'GET /repos/team/app/issues/7/comments': () => [200, marker ? proof(state.sealed) : [{ id: 1, body: '표식 없음' }]],
    'POST /repos/team/app/pulls/7/merge': merge,
  });
  state.sealed = commit(s.git, s.dir, 'src.txt');
  state.head = after ? commit(s.git, s.dir, after) : state.sealed;
  return { ...s, state };
}

test('머지는 증명한 커밋을 함께 보내고, 규칙에 막히면 실패한다', async (t) => {
  let blocked = false;
  const s = await mergeSetup(t, { merge: () => (blocked ? [405, { message: 'Does not have enough approvals' }] : [200]) });
  const ok = await s.run(['pr', 'merge', '7', '--squash']);
  assert.strictEqual(ok.status, 0, ok.err);
  assert.deepStrictEqual(posts(s).at(-1).body, { do: 'squash', head_commit_id: s.state.sealed, delete_branch_after_merge: false });
  blocked = true;
  const no = await s.run(['pr', 'merge', '7']);
  assert.strictEqual(no.status, 1);
  assert.match(no.err, /enough approvals/);
});

test('증명 뒤 코드가 바뀌면 머지하지 않는다', async (t) => {
  const s = await mergeSetup(t, { after: 'src.txt' });
  const r = await s.run(['pr', 'merge', '7']);
  assert.strictEqual(r.status, 1, r.err);
  assert.match(r.err, /STALE_HEAD/);
  assert.strictEqual(posts(s).length, 0);
});

test('증명 뒤 specs/INDEX.md 만 바뀌면 지금 head 로 머지한다', async (t) => {
  const s = await mergeSetup(t, { after: 'specs/INDEX.md' });
  const r = await s.run(['pr', 'merge', '7', `--match-head-commit=${'0'.repeat(40)}`]);
  assert.strictEqual(r.status, 1);
  assert.match(r.err, /--match-head-commit/);
  assert.strictEqual(posts(s).length, 0);
  const ok = await s.run(['pr', 'merge', '7', '--match-head-commit', s.state.head]);
  assert.strictEqual(ok.status, 0, ok.err);
  assert.strictEqual(posts(s).at(-1).body.head_commit_id, s.state.head);
});

test('증명 표식이 없으면 머지하지 않는다', async (t) => {
  const s = await mergeSetup(t, { marker: false });
  const r = await s.run(['pr', 'merge', '7']);
  assert.strictEqual(r.status, 1, r.err);
  assert.match(r.err, /NO_MARKER/);
  assert.strictEqual(posts(s).length, 0);
});

test('확인한 뒤 head 가 바뀌면 머지하지 않는다', async (t) => {
  const s = await mergeSetup(t, { heads: (state, n) => (n === 1 ? state.head : 'f'.repeat(40)) });
  const r = await s.run(['pr', 'merge', '7']);
  assert.strictEqual(r.status, 1, r.out);
  assert.match(r.err, /확인한 커밋과 다르다/);
  assert.strictEqual(posts(s).length, 0);
});

test('번호가 없거나 --auto 면 거부하고, PR 을 못 읽으면 2', async (t) => {
  const s = await mergeSetup(t);
  for (const args of [[], ['feat/x'], ['--merge'], ['7', '--auto'], ['7', '--auto=true'], ['-t', '7']]) {
    const r = await s.run(['pr', 'merge', ...args]);
    assert.strictEqual(r.status, 1, `${args} ${r.err}`);
    assert.match(r.err, /머지하지 않았다/);
  }
  assert.strictEqual((await s.run(['pr', 'merge', '8'])).status, 2);
  assert.strictEqual(posts(s).length, 0);
});

test('GitHub 은 확인한 SHA 를 붙여 gh 에 넘기고, 막히면 gh pr merge 를 부르지 않는다', async (t) => {
  const s = await setup(t);
  const sealed = commit(s.git, s.dir, 'src.txt');
  const log = path.join(s.dir, 'gh.log');
  const view = path.join(s.dir, 'view.json');
  const fake = path.join(s.dir, 'fake-gh.cjs');
  fs.writeFileSync(fake, `const fs = require('fs');
const a = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(a) + '\\n');
if (a[1] === 'view') process.stdout.write(fs.readFileSync(${JSON.stringify(view)}, 'utf8'));
`);
  s.env.VIBE_GH_JS = fake;
  const ran = () => fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const see = (head) => fs.writeFileSync(view, JSON.stringify({ headRefOid: head, comments: proof(sealed) }));

  see(sealed);
  const ok = await s.run(['pr', 'merge', '7', '--squash', '-Ro/n', '--allow-paths', 'docs/']);
  assert.strictEqual(ok.status, 0, ok.err);
  assert.deepStrictEqual(ran(), [
    ['pr', 'view', '7', '--repo', 'o/n', '--json', 'headRefOid,comments'],
    ['pr', 'merge', '--match-head-commit', sealed, '7', '--squash', '-Ro/n'],
  ]);

  fs.rmSync(log);
  see(commit(s.git, s.dir, 'src.txt'));
  assert.strictEqual((await s.run(['pr', 'merge', '7'])).status, 1);
  assert.deepStrictEqual(ran().map((a) => a[1]), ['view']);

  // 다른 명령은 그대로 넘긴다
  fs.rmSync(log);
  await s.run(['pr', 'checks', '7', '--auto']);
  assert.deepStrictEqual(ran(), [['pr', 'checks', '7', '--auto']]);
});

test('라벨은 있을 때만 붙인다', async (t) => {
  const s = await setup(t, { [ONE]: pr(), 'GET /repos/team/app/labels': paged([{ id: 3, name: 'needs-dev-review' }]), 'POST /repos/team/app/issues/7/labels': [] });
  assert.strictEqual((await s.run(['pr', 'edit', '7', '--add-label', 'needs-dev-review'])).status, 0);
  assert.deepStrictEqual(s.calls.at(-1).body, { labels: [3] });
  assert.match((await s.run(['pr', 'edit', '7', '--add-label', '없는 것'])).err, /not found/);
});

test('모르는 명령과 옵션은 오류', async (t) => {
  const s = await setup(t);
  const GITEA = path.join(__dirname, '..', 'lib', 'gitea.cjs'); // pr merge 는 gh.cjs 의 증명 확인을 거치지 않고 옵션 읽기만 본다
  for (const [args, tool] of [[['pr', 'merge', '7', '--admin'], GITEA], [['pr', 'close', '7']], [['api', 'user']]]) {
    const r = await s.run(args, tool);
    assert.strictEqual(r.status, 1);
    assert.match(r.err, /지원하지 않는다/);
  }
  assert.ok(s.calls.every((c) => c.url === '/version'));
});

test('로그인이 없거나 거절되면 통과로 보고하지 않는다', async (t) => {
  const none = await setup(t, {}, { login: false });
  const a = await none.run(['auth', 'status']);
  assert.strictEqual(a.status, 1);
  assert.match(a.err, /로그인이 git 에 저장돼 있지 않다/);
  const bad = await setup(t, { 'GET /user': () => [401, { message: 'invalid username, password or token' }] });
  const b = await bad.run(['auth', 'status']);
  assert.strictEqual(b.status, 1);
  assert.match(b.err, /거절됐다/);
});

test('CI 결과: 통과 · 실패 · 진행 중 · 없음 · 읽지 못함', async (t) => {
  let list = [];
  let broken = false;
  const s = await setup(t, {
    [LIST]: paged([pr()]),
    'GET /repos/team/app/commits/abc1234/status': ({ page }) => (broken ? [500, { message: 'x' }] : [200, { total_count: list.length, statuses: page === 1 ? list : [] }]),
  });
  const ci = async (...states) => {
    list = states.map((status, i) => ({ context: `job-${i}`, status, target_url: '/team/app/actions/runs/1' }));
    return s.run(['--wait', '0', '--interval', '0'], CI);
  };
  assert.strictEqual((await ci('success', 'skipped')).status, 0);
  const fail = await ci('success', 'failure');
  assert.strictEqual(fail.status, 1);
  assert.match(fail.out, new RegExp(`job-1: ${s.base}/team/app/actions`));
  assert.strictEqual((await ci('pending')).status, 4);
  assert.strictEqual((await ci()).status, 3);
  broken = true;
  assert.strictEqual((await ci()).status, 2);
});
