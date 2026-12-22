// ci-status 가 CI 를 읽지 못했을 때 통과로 보고하지 않는지 — 가짜 gh 로 확인한다 (네트워크 없이).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const TOOL = path.join(__dirname, '..', 'tools', 'ci-status.cjs');

function run(t, { stdout = '', stderr = '', status = 0, noGh = false }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-ci-status-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'vibe.config.json'), '{}');
  const env = { ...process.env };
  delete env.VIBE_GH_JS;
  if (noGh) {
    for (const k of Object.keys(env)) if (k.toUpperCase() === 'PATH') delete env[k];
    env.PATH = dir;
  } else {
    env.VIBE_GH_JS = path.join(dir, 'gh.cjs');
    fs.writeFileSync(env.VIBE_GH_JS, `process.stdout.write(${JSON.stringify(stdout)}); process.stderr.write(${JSON.stringify(stderr)}); process.exitCode = ${status};`);
  }
  const r = spawnSync(process.execPath, [TOOL, '--wait', '0', '--interval', '0'], { cwd: dir, env, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const check = (bucket) => ({ name: `job-${bucket}`, state: 'X', bucket, link: 'https://example.com', workflow: 'ci' });

function unreadable(r, reason) {
  assert.strictEqual(r.status, 2, r.out);
  assert.match(r.out, reason);
  assert.doesNotMatch(r.out, /✅/);
}

test('gh 가 없으면 읽지 못함', (t) => unreadable(run(t, { noGh: true }), /gh 를 찾을 수 없다/));

test('로그인이 안 됐으면 읽지 못함', (t) =>
  unreadable(run(t, { stderr: 'To get started with GitHub CLI, please run:  gh auth login\n', status: 4 }), /gh auth login/));

test('GitHub 이 아닌 원격이면 읽지 못함', (t) =>
  unreadable(run(t, { stderr: 'none of the git remotes configured for this repository point to a known GitHub host\n', status: 1 }), /known GitHub host/));

test('출력이 비었거나 빈 목록이면 읽지 못함', (t) => {
  unreadable(run(t, {}), /검사 목록을 주지 않았다/);
  unreadable(run(t, { stdout: '[]' }), /CI 확인 실패/);
});

test('목록을 받으면 종료 코드와 상관없이 목록으로 판정', (t) => {
  assert.strictEqual(run(t, { stdout: JSON.stringify([check('pass'), check('skipping')]) }).status, 0);
  const failed = run(t, { stdout: JSON.stringify([check('pass'), check('fail')]), status: 1 });
  assert.strictEqual(failed.status, 1, failed.out);
  assert.match(failed.out, /실패: job-fail/);
  assert.strictEqual(run(t, { stdout: JSON.stringify([check('pending')]), status: 8 }).status, 4);
});

test('검사가 없는 PR 은 CI 없음', (t) =>
  assert.strictEqual(run(t, { stderr: "no checks reported on the 'x' branch\n", status: 1 }).status, 3));
