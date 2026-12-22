// 개인 설정(vibe.config.local.json) 테스트 — node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { loadConfig, resolveModels } = require('../lib/config.cjs');

delete process.env.VIBE_PROJECT_ROOT;

function project(t, sub = '.') {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-local-test-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const repo = path.join(tmp, 'repo');
  const root = path.join(repo, sub);
  fs.mkdirSync(root, { recursive: true });
  return { tmp, repo, root };
}
const save = (dir, name, value) => fs.writeFileSync(path.join(dir, name), typeof value === 'string' ? value : JSON.stringify(value));
const shared = (dir, value) => save(dir, 'vibe.config.json', value);
const local = (dir, value) => save(dir, 'vibe.config.local.json', value);

test('개인 파일이 없으면 공유 설정 그대로', (t) => {
  const { root } = project(t);
  shared(root, { workers: { enabled: true, model: 'opus' } });
  const cfg = loadConfig(root);
  assert.equal(cfg.localFile, null);
  assert.deepEqual(cfg.workers, { enabled: true, mode: 'worktree', model: 'opus' });
});

test('개인 파일이 적은 칸만 덮는다 (켜기 · 끄기)', (t) => {
  const { root } = project(t);
  shared(root, { specsDir: 'my-specs', workers: { model: 'opus' } });
  local(root, { workers: { enabled: true } });
  const on = loadConfig(root);
  assert.deepEqual(on.workers, { enabled: true, mode: 'worktree', model: 'opus' });
  assert.equal(on.specsDir, 'my-specs');
  shared(root, { workers: { enabled: true } });
  local(root, { workers: { enabled: false } });
  assert.equal(loadConfig(root).workers.enabled, false);
});

test('기능 worktree 는 원본 저장소의 개인 설정을 읽는다', (t) => {
  for (const sub of ['.', 'apps/game']) {
    const { tmp, repo, root } = project(t, sub);
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, stdio: 'pipe' });
    shared(root, {});
    git('init', '-q');
    git('add', '-A');
    git('commit', '-q', '-m', 'init');
    const wt = path.join(tmp, 'wt');
    git('worktree', 'add', '-q', wt, '-b', 'feat');
    const wtRoot = path.join(wt, sub);
    assert.equal(loadConfig(wtRoot).workers.enabled, false);
    local(root, { workers: { enabled: true } });
    assert.equal(loadConfig(wtRoot).workers.enabled, true);
    // worktree 에 따로 둔 파일이 있으면 그쪽이 먼저다
    local(wtRoot, { workers: { enabled: false } });
    assert.equal(loadConfig(wtRoot).workers.enabled, false);
    assert.equal(loadConfig(root).workers.enabled, true);
  }
});

test('판정에 쓰는 칸 · 깨진 JSON 은 오류', (t) => {
  const { root } = project(t);
  shared(root, {});
  for (const bad of [{ checks: [] }, { proof: { prepare: [] } }, { gates: { plan: false } }]) {
    local(root, bad);
    assert.throws(() => loadConfig(root), /개인 설정으로 바꿀 수 없다/);
  }
  local(root, { workers: true });
  assert.throws(() => loadConfig(root), /객체여야/);
  local(root, '{ broken');
  assert.throws(() => loadConfig(root), /vibe\.config\.local\.json 을 JSON 으로 읽지 못했다/);
});

test('개인 호스트가 다르면 공유 역할 모델을 물려받지 않는다', (t) => {
  const { root } = project(t);
  shared(root, { models: { host: 'claude-code', budget: 'large', judgment: 'opus' } });
  local(root, { models: { host: 'codex' } });
  const codex = resolveModels(loadConfig(root));
  assert.equal(codex.host, 'codex');
  assert.equal(codex.judgment, 'inherit');
  local(root, { models: { budget: 'small' } });
  const small = resolveModels(loadConfig(root));
  assert.equal(small.budget, 'small');
  assert.equal(small.judgment, 'opus');
});

test('workers.cjs 와 detect.cjs 도 합친 값을 쓴다', (t) => {
  const { root } = project(t);
  for (const dir of ['Assets', 'Packages', 'ProjectSettings']) fs.mkdirSync(path.join(root, dir));
  save(root, 'Packages/manifest.json', '{}');
  save(root, 'ProjectSettings/ProjectVersion.txt', 'x');
  shared(root, {});
  local(root, { models: { host: 'codex' }, workers: { enabled: true, mode: 'shared-unity' } });
  const run = (script, ...args) => spawnSync(process.execPath, [path.join(__dirname, script), ...args], { cwd: root, encoding: 'utf8' });
  const workers = JSON.parse(run('../tools/workers.cjs').stdout);
  assert.equal(workers.enabled, true);
  assert.equal(path.basename(workers.localFile), 'vibe.config.local.json');
  assert.deepEqual(JSON.parse(run('detect.cjs', '--json').stdout).config.workers, { enabled: true, mode: 'shared-unity' });
  local(root, { checks: [] });
  assert.equal(run('../tools/workers.cjs').status, 1);
});
