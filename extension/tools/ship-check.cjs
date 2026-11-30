#!/usr/bin/env node
// 출시(커밋 · push · PR) 전에 기능 브랜치를 확인한다.
//
//   node tools/ship-check.cjs [--base origin/main] [--no-fetch]
//
// 실패 조건
//   1. 기능 브랜치가 vibe 확장 파일을 바꿨다 — 확장 설치 · 업데이트는 main 에서만 (브랜치마다 따로 설치하면 add/add 충돌)
//   2. base 와 합치면 충돌이 난다 — PR 을 만든 뒤가 아니라 지금 알린다
// 아직 커밋 안 한 변경도 본다 (커밋 직전에 돌려도 된다).
const { spawnSync } = require('child_process');
const { loadConfig } = require('../lib/config.cjs');

const VIBE_PATHS = [/^\.specify\/extensions\//, /^\.specify\/extensions\.yml$/, /^\.claude\/skills\/speckit-vibe-/, /^\.cursor\/(?:skills|commands)\/speckit[.-]vibe/];

function git(args, cwd) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim(), status: r.status };
}

function shipCheck({ base, fetch = true, cfg = loadConfig() }) {
  const cwd = cfg.root;
  const failures = [];
  if (fetch) {
    const remote = base.split('/')[0];
    git(['fetch', '-q', remote], cwd);
  }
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
  return { ok: failures.length === 0, failures, vibeTouched };
}

if (require.main === module) {
  const cfg = loadConfig();
  const i = process.argv.indexOf('--base');
  const base = i >= 0 ? process.argv[i + 1] : cfg.worktree.base;
  const r = shipCheck({ base, fetch: !process.argv.includes('--no-fetch'), cfg });
  if (r.ok) {
    console.log(`SHIP OK — ${base} 와 충돌 없음 · vibe 확장 파일 안 건드림`);
    process.exit(0);
  }
  console.error('SHIP FAIL');
  r.failures.forEach((f) => console.error(`  - ${f}`));
  process.exit(1);
}

module.exports = { shipCheck };
