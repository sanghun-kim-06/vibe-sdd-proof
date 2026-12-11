const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { spawnSync } = require('node:child_process');
const { sharedWorker } = require('./shared-worker.cjs');

test('two Codex features share one Unity root and take turns writing', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-shared-worker-test-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = path.join(fs.realpathSync(temp), 'unity');
  for (const name of ['Assets', 'Packages', 'ProjectSettings', 'specs/001-existing']) {
    fs.mkdirSync(path.join(root, name), { recursive: true });
  }
  fs.writeFileSync(path.join(root, 'Packages/manifest.json'), '{}');
  fs.writeFileSync(path.join(root, 'ProjectSettings/ProjectVersion.txt'), 'Unity test fixture');

  const cfg = {
    root, specsDir: 'specs', abs: (file) => path.resolve(root, file),
    workers: { enabled: true, mode: 'shared-unity' }, models: { host: 'codex' },
  };
  const terminals = [{ address: 't1', state: 'live' }, { address: 't2', state: 'live' }];
  const starts = [];
  function hc(args) {
    const [command, address] = args;
    if (command === 'get') return terminals.find((item) => item.address === address);
    if (command === 'ls') {
      return { terminals: terminals.filter((item) => args.includes(item.projectLabel) && args.includes(item.featureLabel)) };
    }
    assert.equal(command, 'run');
    assert.equal(args[args.indexOf('--cwd') + 1], root);
    const child = {
      address: `t${terminals.length + 1}`,
      state: 'live',
      cwd: root,
      parent: args[args.indexOf('--parent') + 1],
      projectLabel: args.find((arg) => arg.startsWith('vibe-project=')),
      featureLabel: args.find((arg) => arg.startsWith('vibe-feature=')),
    };
    starts.push(args);
    terminals.push(child);
    return child;
  }

  const worker = sharedWorker(cfg, hc, temp);
  const movement = worker.launch('t1', 'box-movement');
  const states = path.join(temp, 'vibe-sdd-proof', 'shared-workers');
  const state = path.join(states, fs.readdirSync(states)[0]);
  const legacyUpdate = path.join(state, 'update.json');
  const exited = spawnSync(process.execPath, ['-e', '']);
  assert.equal(exited.status, 0);
  assert.throws(() => process.kill(exited.pid, 0), { code: 'ESRCH' });

  fs.writeFileSync(legacyUpdate, JSON.stringify({ pid: process.pid }));
  assert.throws(() => worker.launch('t1', 'box-controller'), /Retry shortly/);
  assert.equal(fs.existsSync(legacyUpdate), true);
  fs.writeFileSync(legacyUpdate, JSON.stringify({ pid: exited.pid }));
  const controller = worker.launch('t1', 'box-controller');
  assert.equal(fs.existsSync(legacyUpdate), false);
  fs.writeFileSync(legacyUpdate, JSON.stringify({ pid: exited.pid }));
  const staleUpdate = path.join(state, `update.${exited.pid}.lock`);
  fs.writeFileSync(staleUpdate, '');
  const liveUpdate = path.join(state, `update.${process.pid}.lock`);
  fs.writeFileSync(liveUpdate, '');
  assert.throws(() => worker.acquire(movement.number, movement.terminal), /Retry shortly/);
  assert.equal(fs.existsSync(liveUpdate), true);
  fs.unlinkSync(liveUpdate);
  assert.equal(worker.acquire(movement.number, movement.terminal).acquired, true);
  assert.equal(fs.existsSync(legacyUpdate), false);
  assert.equal(fs.existsSync(staleUpdate), false);
  assert.equal(movement.number, '002');
  assert.equal(controller.number, '003');
  assert.notEqual(movement.terminal, controller.terminal);
  assert.equal(movement.project, controller.project);
  assert.equal(worker.launch('t1', 'box-movement').terminal, movement.terminal);
  assert.throws(() => worker.launch('t2', 'box-movement'), /another coordinator/);
  assert.equal(starts.length, 2);
  assert.equal(worker.acquire(movement.number, movement.terminal).acquired, true);
  assert.equal(worker.acquire(controller.number, controller.terminal).acquired, false);
  assert.equal(worker.release(controller.number, controller.terminal).released, false);
  assert.equal(worker.release(movement.number, movement.terminal).released, true);
  assert.equal(worker.acquire(controller.number, controller.terminal).acquired, true);
  assert.equal(worker.status().owner.terminal, controller.terminal);

  terminals.find((item) => item.address === controller.terminal).state = 'finished';
  assert.equal(worker.acquire(movement.number, movement.terminal).acquired, true);
  assert.equal(worker.status().owner.terminal, movement.terminal);
  assert.deepEqual(fs.readdirSync(root).sort(), ['Assets', 'Packages', 'ProjectSettings', 'specs']);
  assert.throws(() => sharedWorker({ ...cfg, workers: { enabled: true, mode: 'worktree' } }, hc), /shared-unity/);
});

test('Codex Unity workers require opt-in and retain saved choices', (t) => {
  const { loadConfig } = require('../lib/config.cjs');
  const { execFileSync } = require('node:child_process');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-unity-default-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const name of ['Assets', 'Packages', 'ProjectSettings']) {
    fs.mkdirSync(path.join(root, name));
  }
  fs.writeFileSync(path.join(root, 'Packages/manifest.json'), '{}');
  fs.writeFileSync(path.join(root, 'ProjectSettings/ProjectVersion.txt'), 'Unity test fixture');

  const detect = (...args) => JSON.parse(execFileSync(process.execPath,
    [path.join(__dirname, 'detect.cjs'), '--json', ...args],
    { cwd: root, env: { ...process.env, VIBE_PROJECT_ROOT: root }, encoding: 'utf8' })).config.workers;
  const save = (config) => fs.writeFileSync(path.join(root, 'vibe.config.json'), JSON.stringify(config));
  const codex = { models: { host: 'codex' } };
  const shared = { enabled: true, mode: 'shared-unity' };
  const disabled = { enabled: false, mode: 'shared-unity' };
  assert.deepEqual(detect('--host', 'codex'), disabled);
  assert.equal(loadConfig(root).workers.enabled, false);
  assert.equal(detect('--host', 'claude-code'), undefined);
  save(codex);
  assert.deepEqual(detect(), disabled);
  assert.equal(loadConfig(root).workers.mode, 'shared-unity');
  assert.equal(loadConfig(root).workers.enabled, false);
  save({ ...codex, workers: { mode: 'shared-unity' } });
  assert.deepEqual(detect(), disabled);
  assert.equal(loadConfig(root).workers.enabled, false);

  save({ ...codex, workers: shared });
  assert.deepEqual(detect(), shared);
  assert.equal(loadConfig(root).workers.enabled, true);

  save({ ...codex, workers: { enabled: false } });
  assert.deepEqual(detect(), { enabled: false, mode: 'shared-unity' });
  assert.equal(loadConfig(root).workers.enabled, false);
  save({ ...codex, workers: { enabled: true } });
  assert.deepEqual(detect(), { enabled: true, mode: 'worktree' });
  save({ ...codex, workers: { enabled: true, mode: 'worktree' } });
  assert.equal(loadConfig(root).workers.mode, 'worktree');
  save({ models: { host: 'claude-code' } });
  assert.equal(loadConfig(root).workers.enabled, false);
  assert.equal(loadConfig(root).workers.mode, 'worktree');

  fs.unlinkSync(path.join(root, 'ProjectSettings/ProjectVersion.txt'));
  save(codex);
  assert.equal(detect(), undefined);
  assert.equal(loadConfig(root).workers.enabled, false);
});
