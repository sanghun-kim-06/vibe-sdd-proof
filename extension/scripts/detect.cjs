#!/usr/bin/env node
// 프로젝트를 읽어 vibe.config.json 값을 추정한다 — /vibe-setup 의 «모르겠어요» 선택지가 쓴다.
//
//   node scripts/detect.cjs            → 사람용 요약
//   node scripts/detect.cjs --json     → { config: {...}, notes: [...], app: bool }
//
// 추정만 한다. 파일을 쓰지 않는다. 모르는 칸은 비워 두고 notes 에 이유를 적는다.
const fs = require('fs');
const path = require('path');
const { findProjectRoot, isUnityProject, resolveWorkers, findLocalFile, readLocal, applyLocal } = require('../lib/config.cjs');

const root = findProjectRoot();
const exists = (...p) => fs.existsSync(path.join(root, ...p));
const readJson = (...p) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, ...p), 'utf8'));
  } catch {
    return null;
  }
};

const notes = [];
const config = { proof: { prepare: [] }, testReports: {}, worktree: {}, server: {} };

// 웹 앱이 루트 또는 흔한 하위 폴더에 있나
const webDir = ['.', 'web', 'frontend', 'app', 'client'].find((d) => exists(d, 'package.json')) || null;
const pkg = webDir ? readJson(webDir, 'package.json') : null;
const deps = pkg ? { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) } : {};
const scripts = (pkg && pkg.scripts) || {};
const isUnity = isUnityProject(root);
const hostOption = process.argv.indexOf('--host');
const localFile = findLocalFile(root);
const sharedConfig = readJson('vibe.config.json');
const savedConfig = localFile ? applyLocal(sharedConfig || {}, readLocal(localFile)) : sharedConfig;
const host = hostOption === -1 ? savedConfig?.models?.host : process.argv[hostOption + 1];
if (isUnity && host === 'codex') {
  const { enabled, mode } = resolveWorkers(root, host, savedConfig?.workers);
  config.workers = { enabled, mode };
}
const app = !!(isUnity || pkg || exists('pyproject.toml') || exists('requirements.txt'));
const rel = (d, f) => (d === '.' ? f : `${d}/${f}`);
const inDir = (d, cmd) => (d === '.' ? cmd : `cd ${d} && ${cmd}`);

// 패키지 매니저 · 의존성 설치 (새 worktree 엔 node_modules 가 없다)
const setup = [];
if (webDir) {
  if (exists(webDir, 'pnpm-lock.yaml')) setup.push(inDir(webDir, 'pnpm install --frozen-lockfile'));
  else if (exists(webDir, 'yarn.lock')) setup.push(inDir(webDir, 'yarn install --frozen-lockfile'));
  else if (exists(webDir, 'package-lock.json')) setup.push(inDir(webDir, 'npm ci'));
  else setup.push(inDir(webDir, 'npm install'));
}
if (exists('uv.lock')) setup.push('uv sync');
else if (exists('requirements.txt')) setup.push('pip install -r requirements.txt');
if (setup.length) config.worktree.setup = setup.join(' && ');

// 서버 기동
if (pkg) {
  const dev = scripts.dev || '';
  const start = scripts.start || '';
  let cmd = '';
  if (/\bvite\b/.test(dev) || deps.vite) cmd = 'npm run dev -- --port {port} --strictPort';
  else if (/\bnext\b/.test(dev) || deps.next) cmd = 'npm run dev -- -p {port}';
  else if (start) cmd = 'npm start';
  else if (dev) cmd = 'npm run dev';
  if (cmd) {
    config.server.start = cmd;
    config.server.cwd = webDir;
    config.server.healthz = '/';
    if (cmd === 'npm start' || cmd === 'npm run dev') notes.push(`서버가 포트를 env PORT 로 받는지 확인 필요 (${cmd})`);
  } else {
    notes.push('package.json 에 dev · start 스크립트가 없어 서버 기동 명령을 모른다');
  }
}
if (!config.server.start && (exists('pyproject.toml') || exists('requirements.txt'))) {
  notes.push('파이썬 서버 기동 명령은 추정하지 않는다 (예: uvicorn app.main:app --port {port})');
}

// 테스트 리포트 (판정기가 SC id 를 찾는 JSON)
if (deps.vitest) {
  config.testReports.vitest = 'verify-out/sc-vitest.json';
  config.proof.prepare.push(inDir(webDir, `npx vitest run --reporter=json --outputFile=${webDir === '.' ? '' : '../'}verify-out/sc-vitest.json`));
} else if (deps.jest) {
  config.testReports.vitest = 'verify-out/sc-jest.json';
  config.proof.prepare.push(inDir(webDir, `npx jest --json --outputFile=${webDir === '.' ? '' : '../'}verify-out/sc-jest.json`));
  notes.push('jest JSON 은 vitest 칸(testReports.vitest)으로 읽는다 (형식이 같다)');
}
const pyDir = ['.', 'api', 'backend', 'server'].find((d) => exists(d, 'pytest.ini')
  || (exists(d, 'pyproject.toml') && /\[tool\.pytest/.test(fs.readFileSync(path.join(root, d, 'pyproject.toml'), 'utf8')))
  || (exists(d, 'pyproject.toml') && exists(d, 'tests')));
if (pyDir) {
  config.testReports.pytest = 'verify-out/sc-pytest.json';
  config.proof.prepare.push(inDir(pyDir, `pytest -q --json-report --json-report-file=${pyDir === '.' ? '' : '../'}verify-out/sc-pytest.json`));
  notes.push(`pytest (${pyDir}) — JSON 리포트는 pytest-json-report 플러그인이 필요하다 (pip install pytest-json-report). DB 가 필요한 테스트면 env 를 확인`);
}

// 공통 검사 — 개발자가 이미 관리하는 명령을 가리킨다. 묶음 스크립트(verify · check · ci)가 있으면 그것 하나.
const checks = [];
if (pkg) {
  const agg = ['verify', 'check', 'ci', 'validate'].find((k) => scripts[k]);
  if (agg) checks.push({ name: agg, run: `npm run ${agg}`, cwd: webDir });
  else {
    for (const k of ['lint', 'typecheck', 'type-check', 'test', 'build']) {
      if (!scripts[k]) continue;
      // test 가 watch 모드로 멈추지 않게
      const run = k === 'test' && /vitest(?!\s+run)/.test(scripts[k]) ? 'npx vitest run' : `npm run ${k}`;
      checks.push({ name: k, run, cwd: webDir });
    }
  }
}
if (pyDir) checks.push({ name: 'pytest', run: 'pytest -q', cwd: pyDir });
if (exists('ruff.toml') || (exists('pyproject.toml') && /\[tool\.ruff/.test(fs.readFileSync(path.join(root, 'pyproject.toml'), 'utf8')))) {
  checks.push({ name: 'ruff', run: 'ruff check .', cwd: '.' });
}
if (checks.length) config.checks = checks.map((c) => (c.cwd && c.cwd !== '.' ? c : { name: c.name, run: c.run }));
const wfDir = path.join(root, '.github', 'workflows');
if (fs.existsSync(wfDir)) {
  const runs = [];
  for (const f of fs.readdirSync(wfDir).filter((x) => /\.ya?ml$/.test(x))) {
    for (const m of fs.readFileSync(path.join(wfDir, f), 'utf8').matchAll(/^\s*-?\s*run:\s*(.+)$/gm)) runs.push(`${f}: ${m[1].trim()}`);
  }
  if (runs.length) notes.push(`CI 가 돌리는 명령 (공통 검사와 맞는지 개발자 확인): ${runs.slice(0, 6).join(' | ')}`);
} else if (checks.length) {
  notes.push('CI 워크플로가 없다 — PR 에서 같은 검사를 돌리려면 개발자가 .github/workflows 를 추가');
}
if (!checks.length && app) notes.push('공통 검사(린트 · 테스트 스크립트)를 찾지 못했다 — 개발자가 package.json 등에 verify 스크립트를 두면 그걸 가리킨다');

// 화면 증명
const hasPlaywright = !!(deps.playwright || deps['@playwright/test']);
if (webDir && !hasPlaywright) notes.push(`화면 증명에 playwright 가 필요하다: ${inDir(webDir, 'npm i -D playwright')}`);
if (webDir && webDir !== '.') config.playwright = { modulePaths: [webDir] };

if (!app) notes.push('앱이 보이지 않는다 — 빈 저장소면 /vibe-setup 이 앱 뼈대(templates/starter)를 제안한다');

// 빈 칸 정리
for (const k of Object.keys(config)) {
  const v = config[k];
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const kk of Object.keys(v)) if (Array.isArray(v[kk]) && !v[kk].length) delete v[kk];
    if (!Object.keys(v).length) delete config[k];
  }
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ app, webDir, config, notes }, null, 2));
} else {
  console.log(`앱: ${app ? (webDir ? `웹 (${webDir})` : '있음') : '없음'}`);
  console.log(JSON.stringify(config, null, 2));
  notes.forEach((n) => console.log(`- ${n}`));
}
