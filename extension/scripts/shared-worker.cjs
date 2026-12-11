#!/usr/bin/env node
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { parseArgs } = require('node:util');
const { isUnityProject, loadConfig } = require('../lib/config.cjs');

function read(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

function createExclusive(file, value) {
  const staging = `${file}.${randomUUID()}.tmp`;
  fs.writeFileSync(staging, JSON.stringify(value), { flag: 'wx' });
  try {
    fs.linkSync(staging, file);
    return true;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return false;
  } finally {
    fs.unlinkSync(staging);
  }
}

function isRunning(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    if (error.code === 'EPERM') return true;
    throw error;
  }
}

function unlinkIfPresent(file) {
  try {
    fs.unlinkSync(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function samePath(a, b) {
  return typeof a === 'string' && (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
}

function sameWorker(a, b) {
  return a?.number === b.number && a?.terminal === b.terminal;
}

function runHerdr(args) {
  const result = spawnSync('hc', args, { encoding: 'utf8', timeout: 15000, windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim() || result.stdout.trim() || 'Herdr command failed.');
  return JSON.parse(result.stdout);
}

function sharedWorker(cfg, hc = runHerdr, stateRoot = os.tmpdir()) {
  if (!cfg.workers.enabled || cfg.workers.mode !== 'shared-unity' || cfg.models.host !== 'codex') {
    throw new Error('Enable workers.mode=shared-unity for the Codex host.');
  }

  const root = fs.realpathSync(cfg.root);
  if (!isUnityProject(root)) {
    throw new Error('Shared workers require a Unity project root.');
  }
  const rootKey = process.platform === 'win32' ? root.toLowerCase() : root;
  const key = createHash('sha256').update(rootKey).digest('hex').slice(0, 24);
  const state = path.join(stateRoot, 'vibe-sdd-proof', 'shared-workers', key);
  const projectLabel = `vibe-project=${root}`;
  const writeLock = path.join(state, 'writer.json');
  const legacyStateLock = path.join(state, 'update.json');
  const stateLock = path.join(state, `update.${process.pid}.lock`);
  const jobPath = (number) => path.join(state, `${number}.json`);
  const get = (id) => hc(['get', id, '--json']);
  const listFeature = (number) => hc(['ls', '--json', '--label', projectLabel, '--label', `vibe-feature=${number}`]).terminals;

  function update(operation) {
    fs.mkdirSync(state, { recursive: true });
    const busy = () => new Error('Another command is updating the shared Unity project. Retry shortly.');
    // Publish our PID before checking for other holders. Contenders can back out
    // together, and stale cleanup only removes files named for dead owners.
    try {
      fs.writeFileSync(stateLock, '', { flag: 'wx' });
    } catch (error) {
      if (error.code === 'EEXIST') throw busy();
      throw error;
    }
    try {
      const legacy = read(legacyStateLock);
      if (legacy) {
        if (isRunning(legacy.pid)) throw busy();
        unlinkIfPresent(legacyStateLock);
      }
      for (const file of fs.readdirSync(state)) {
        const match = /^update\.(\d+)\.lock$/.exec(file);
        if (!match || Number(match[1]) === process.pid) continue;
        if (isRunning(Number(match[1]))) throw busy();
        unlinkIfPresent(path.join(state, file));
      }
      return operation();
    } finally {
      fs.unlinkSync(stateLock);
    }
  }

  function assertWorker(job) {
    const worker = get(job.terminal);
    if (worker.state !== 'live' || worker.parent !== job.parent || !samePath(worker.cwd, root)) {
      throw new Error('The registered worker is no longer running for this Unity project.');
    }
  }

  function launch(parent, slug) {
    if (!/^t[0-9a-z]+$/.test(parent ?? '') || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug ?? '')) {
      throw new Error('Provide a local Herdr parent ID and a lowercase feature slug.');
    }
    const coordinator = get(parent);
    if (coordinator.state !== 'live' || coordinator.labels?.['vibe-feature']) {
      throw new Error('Choose an active coordinator terminal rather than a feature worker.');
    }

    return update(() => {
      const jobs = fs.readdirSync(state).filter((name) => /^\d+\.json$/.test(name))
        .map((name) => read(path.join(state, name)));
      const specs = cfg.abs(cfg.specsDir);
      const specDirs = fs.existsSync(specs) ? fs.readdirSync(specs, { withFileTypes: true })
        .filter((entry) => entry.isDirectory()).map((entry) => /^(\d+)-(.+)$/.exec(entry.name)).filter(Boolean) : [];
      const prior = jobs.find((job) => job.slug === slug);
      const existing = specDirs.find((item) => item[2] === slug);
      const number = prior?.number ?? existing?.[1] ?? String(Math.max(
        0, ...jobs.map((job) => Number(job.number)).filter((n) => n !== 999),
        ...specDirs.map((item) => Number(item[1])).filter((n) => n !== 999),
      ) + 1).padStart(3, '0');
      const label = `vibe-feature=${number}`;
      const live = listFeature(number).find((worker) => worker.state === 'live');
      if (live && live.parent !== parent) throw new Error('This feature already has a worker under another coordinator.');

      const model = cfg.workers.codexModel;
      if (model && model !== 'inherit' && !/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error('Invalid workers.codexModel.');
      const argv = process.platform === 'win32' ? ['cmd.exe', '/d', '/c', 'codex'] : ['codex'];
      if (model && model !== 'inherit') argv.push('--model', model);
      const worker = live ?? hc(['run', '--json', '--bg', '--parent', parent, '--cwd', root,
        '--label', projectLabel, '--label', label, '--', ...argv]);
      if (worker.parent !== parent || !samePath(worker.cwd, root)) throw new Error('Herdr returned the wrong parent or Unity project.');
      const job = { number, slug, terminal: worker.address, parent, project: root, reused: Boolean(live) };
      const destination = jobPath(number);
      const staging = `${destination}.${randomUUID()}.tmp`;
      try {
        fs.writeFileSync(staging, JSON.stringify(job), { flag: 'wx' });
        fs.renameSync(staging, destination);
      } finally {
        unlinkIfPresent(staging);
      }
      return job;
    });
  }

  function getJob(number, terminal) {
    if (!/^\d{3,}$/.test(number ?? '') || !/^t[0-9a-z]+$/.test(terminal ?? '')) {
      throw new Error('Provide the feature number and the registered terminal ID.');
    }
    const job = read(jobPath(number));
    if (!job || job.terminal !== terminal) throw new Error('This terminal is not registered for the feature.');
    return job;
  }

  function acquire(number, terminal) {
    return update(() => {
      const job = getJob(number, terminal);
      assertWorker(job);
      const owner = read(writeLock);
      if (sameWorker(owner, job)) return { acquired: true, owner };
      if (owner && listFeature(owner.number).some((worker) => worker.address === owner.terminal && worker.state === 'live')) {
        return { acquired: false, owner };
      }
      if (owner) fs.unlinkSync(writeLock);
      createExclusive(writeLock, job);
      return { acquired: true, owner: job };
    });
  }

  function release(number, terminal) {
    return update(() => {
      const job = getJob(number, terminal);
      const owner = read(writeLock);
      if (!sameWorker(owner, job)) return { released: false, owner };
      fs.unlinkSync(writeLock);
      return { released: true };
    });
  }

  return { launch, acquire, release, status: () => ({ project: root, owner: read(writeLock) }) };
}

if (require.main === module) {
  try {
    const [command, ...args] = process.argv.slice(2);
    const { values } = parseArgs({ args, options: {
      parent: { type: 'string' }, slug: { type: 'string' },
      number: { type: 'string' }, terminal: { type: 'string' },
    } });
    const worker = sharedWorker(loadConfig());
    let result;
    if (command === 'launch') result = worker.launch(values.parent, values.slug);
    else if (command === 'acquire') result = worker.acquire(values.number, values.terminal);
    else if (command === 'release') result = worker.release(values.number, values.terminal);
    else if (command === 'status') result = worker.status();
    else throw new Error('Usage: shared-worker.cjs launch|acquire|release|status');
    console.log(JSON.stringify(result));
    if (result.acquired === false || result.released === false) process.exitCode = 3;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { sharedWorker };
