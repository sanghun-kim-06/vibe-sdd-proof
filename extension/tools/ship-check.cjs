#!/usr/bin/env node
// 출시(커밋 · push · PR) 전에 기능 브랜치를 확인한다.
//
//   node tools/ship-check.cjs [--base origin/main] [--no-fetch] [--allow-check-changes] [--json]
//
// 실패 조건
//   1. 기능 브랜치가 vibe 확장 파일을 바꿨다 — 확장 설치 · 업데이트는 main 에서만 (브랜치마다 따로 설치하면 add/add 충돌)
//   2. base 와 합치면 충돌이 난다 — PR 을 만든 뒤가 아니라 지금 알린다
//   3. 검사를 약하게 만드는 변경 — 린트 · 타입 · 테스트 · CI 설정 파일을 바꿨거나, 검사를 끄는 줄(eslint-disable ·
//      @ts-ignore · noqa · .skip · .only …)을 더했다. 개발자가 관리하는 영역이라 «개발자 확인 필요».
//      확인을 받았으면 --allow-check-changes 로 통과시키고, PR 본문에 그대로 적는다.
//   4. 채점 기준이 바뀌었다 — 검사 설정 · 승인된 스펙 · 기존 테스트의 기대값 (lib/lock.cjs).
//      --allow-check-changes 로는 지나가지 못한다. tools/lock.cjs approve 로 항목마다 승인한다.
// 아직 커밋 안 한 변경도 본다 (커밋 직전에 돌려도 된다).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadConfig } = require('../lib/config.cjs');
const { checkLock, describe } = require('../lib/lock.cjs');

const VIBE_PATHS = [/^\.specify\/extensions\//, /^\.specify\/extensions\.yml$/, /^\.(?:claude|agents)\/skills\/speckit-vibe-/, /^\.cursor\/(?:skills|commands)\/speckit[.-]vibe/];

// 개발자가 관리하는 검사 설정
const CHECK_CONFIG = [
  /(^|\/)(\.eslintrc[^/]*|eslint\.config\.[cm]?[jt]s)$/,
  /(^|\/)(\.prettierrc[^/]*|prettier\.config\.[cm]?[jt]s|\.stylelintrc[^/]*|stylelint\.config\.[cm]?js)$/,
  /(^|\/)tsconfig[^/]*\.json$/,
  /(^|\/)(vitest|jest|playwright|vite)\.config\.[cm]?[jt]s$/,
  /(^|\/)(pytest\.ini|setup\.cfg|tox\.ini|ruff\.toml|\.ruff\.toml|mypy\.ini|\.flake8|\.pylintrc|\.coveragerc)$/,
  /(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/,
  /(^|\/)(\.husky\/|\.pre-commit-config\.ya?ml$|lefthook\.ya?ml$)/,
  /(^|\/)tools\/lint-[^/]+$/,
];
// 파일 전체가 아니라 «검사 칸» 만 보는 파일
const CHECK_SECTIONS = [
  { re: /(^|\/)package\.json$/, line: /"(lint|test|typecheck|type-check|verify|check|ci|build)[^"]*"\s*:/ },
  { re: /(^|\/)pyproject\.toml$/, line: /^\s*\[tool\.(pytest|ruff|mypy|coverage|pylint|black|isort)/ },
];
// 검사를 끄는 줄
const SUPPRESS = [
  { re: /eslint-disable/, what: 'eslint-disable' },
  { re: /@ts-(ignore|nocheck|expect-error)/, what: '@ts-ignore 류' },
  { re: /#\s*(noqa|type:\s*ignore|pragma:\s*no cover)/, what: 'noqa · type: ignore' },
  { re: /\b(it|test|describe)\.(skip|only|todo)\s*\(|\b(xit|xdescribe|fit|fdescribe)\s*\(/, what: '테스트 건너뛰기 · only' },
  { re: /@pytest\.mark\.(skip|xfail)|pytest\.skip\(/, what: 'pytest skip · xfail' },
  { re: /--no-verify|\|\|\s*true\b|continue-on-error:\s*true/, what: '실패 무시' },
];

function git(args, cwd) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim(), status: r.status };
}

/** merge-base 이후 더해진 줄 (커밋 · 작업 중 · 새 파일 모두) → [{ file, line }] */
function addedLines(cwd, mb) {
  const out = [];
  let file = null;
  for (const l of git(['diff', '-U0', '--no-color', mb, '--'], cwd).out.split('\n')) {
    if (l.startsWith('+++ ')) file = l.slice(4).replace(/^b\//, '');
    else if (l.startsWith('+') && !l.startsWith('+++') && file) out.push({ file, line: l.slice(1) });
  }
  for (const f of git(['ls-files', '--others', '--exclude-standard'], cwd).out.split('\n').filter(Boolean)) {
    const p = path.join(cwd, f);
    try {
      if (fs.statSync(p).size < 2 * 1024 * 1024) fs.readFileSync(p, 'utf8').split('\n').forEach((line) => out.push({ file: f, line }));
    } catch {
      /* skip */
    }
  }
  return out;
}

function checkWeakening(cwd, mb, changed) {
  const items = [];
  for (const f of changed) {
    if (VIBE_PATHS.some((re) => re.test(f))) continue;
    if (CHECK_CONFIG.some((re) => re.test(f))) items.push(`검사 설정 파일 변경: ${f}`);
  }
  const added = addedLines(cwd, mb).filter((a) => !VIBE_PATHS.some((re) => re.test(a.file)));
  for (const s of CHECK_SECTIONS) {
    const files = new Set(added.filter((a) => s.re.test(a.file) && s.line.test(a.line)).map((a) => a.file));
    for (const f of files) items.push(`검사 명령 칸 변경: ${f}`);
  }
  for (const s of SUPPRESS) {
    const hits = added.filter((a) => s.re.test(a.line) && !/\.md$/.test(a.file));
    if (hits.length) items.push(`검사 끄는 줄 추가 (${s.what}) ${hits.length}곳: ${[...new Set(hits.map((h) => h.file))].slice(0, 3).join(', ')}`);
  }
  return items;
}

function shipCheck({ base, fetch = true, allowCheckChanges = false, cfg = loadConfig() }) {
  const cwd = cfg.root;
  const failures = [];
  if (fetch) git(['fetch', '-q', base.split('/')[0]], cwd);
  if (!git(['rev-parse', '--verify', base], cwd).ok) return { ok: false, failures: [`base 를 찾을 수 없다: ${base}`] };

  const mb = git(['merge-base', base, 'HEAD'], cwd).out;
  const changed = new Set([
    ...git(['diff', '--name-only', `${mb}..HEAD`], cwd).out.split('\n'),
    ...git(['diff', '--name-only', 'HEAD'], cwd).out.split('\n'),
    ...git(['ls-files', '--others', '--exclude-standard'], cwd).out.split('\n'),
  ].filter(Boolean));
  const vibeTouched = [...changed].filter((f) => VIBE_PATHS.some((re) => re.test(f)));
  if (vibeTouched.length) {
    failures.push(`기능 브랜치가 vibe 확장 파일 ${vibeTouched.length}개를 바꿨다 — 확장 설치 · 업데이트는 main 에서만. `
      + `main 에서 /vibe-setup 으로 올린 뒤 이 브랜치는 main 을 받아(merge) 확장 파일을 main 쪽으로 맞춘다. 예: ${vibeTouched.slice(0, 3).join(', ')}`);
  }

  const mt = git(['merge-tree', '--write-tree', '--name-only', base, 'HEAD'], cwd);
  if (mt.status === 1) {
    const files = mt.out.split('\n').slice(1).filter((l) => l && !/^(Auto-merging|CONFLICT)/.test(l));
    failures.push(`${base} 와 합치면 충돌 ${files.length}개 — PR 전에 이 브랜치에서 \`git merge ${base}\` 로 풀고 증명을 다시 돌린다. 예: ${files.slice(0, 3).join(', ')}`);
  } else if (!mt.ok) {
    failures.push(`충돌 확인 실패 (git 2.38+ 필요): ${mt.err}`);
  }

  const checkChanges = checkWeakening(cwd, mb, changed);
  if (checkChanges.length && !allowCheckChanges) {
    failures.push(`검사를 약하게 만들 수 있는 변경 ${checkChanges.length}건 — 개발자 확인 필요. 확인받으면 --allow-check-changes 로 다시, PR 본문 «검사 설정 변경» 에 그대로 적는다:\n      · ${checkChanges.join('\n      · ')}`);
  }

  let lock = { items: [], notes: [] };
  try {
    lock = checkLock({ cfg, fallbackBase: base });
    const open = lock.items.filter((x) => !x.approved);
    if (open.length) failures.push(`채점 기준이 바뀌었다 ${open.length}건 — 되돌리거나, 사용자에게 전후를 보이고 승인받는다 (tools/lock.cjs approve)\n${open.map((x) => `    ${describe(x)}`).join('\n')}`);
  } catch (e) {
    failures.push(`채점 기준을 확인하지 못했다: ${e.message}`);
  }
  const lockApproved = lock.items.filter((x) => x.approved);
  return { ok: failures.length === 0, failures, vibeTouched, checkChanges, lockApproved, lockNotes: lock.notes };
}

if (require.main === module) {
  const cfg = loadConfig();
  const i = process.argv.indexOf('--base');
  const base = i >= 0 ? process.argv[i + 1] : cfg.worktree.base;
  const r = shipCheck({ base, fetch: !process.argv.includes('--no-fetch'), allowCheckChanges: process.argv.includes('--allow-check-changes'), cfg });
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  if (r.ok) {
    console.log(`SHIP OK — ${base} 와 충돌 없음 · vibe 확장 파일 안 건드림${r.checkChanges.length ? ` · 검사 설정 변경 ${r.checkChanges.length}건(확인됨 — PR 본문에 적을 것)` : ' · 검사 약화 없음'}`);
    if (r.lockApproved.length) console.log(`승인된 채점 기준 변경 ${r.lockApproved.length}건 — PR 본문에 «개발자 확인 필요» 로 적을 것\n${r.lockApproved.map((x) => `    ${describe(x)}\n      이유: ${x.approved.reason}`).join('\n')}`);
    r.lockNotes.forEach((n) => console.log(`참고: ${n}`));
    process.exit(0);
  }
  console.error('SHIP FAIL');
  r.failures.forEach((f) => console.error(`  - ${f}`));
  process.exit(1);
}

module.exports = { shipCheck, checkWeakening };
