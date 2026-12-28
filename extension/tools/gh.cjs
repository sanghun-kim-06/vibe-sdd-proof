#!/usr/bin/env node
// gh 와 같은 인자를 받아 원격 저장소에 맞게 실행한다. GitHub 이면 gh 그대로, Gitea 면 lib/gitea.cjs.
//
//   node tools/gh.cjs auth status
//   node tools/gh.cjs pr create --base main --head <브랜치> --title "…" --body-file <파일>
//   node tools/gh.cjs pr merge <번호> --merge [--allow-paths a,b]
//
// pr merge 는 증명한 커밋만 합친다. verify-seal 확인을 통과한 head 를 --match-head-commit 으로 고정해 넘긴다.
// 종료: 1 = 막음 · 2 = 확인 못 함 (둘 다 머지 명령을 부르지 않는다)
const { spawnSync } = require('child_process');
const { ghSpawn } = require('../lib/gh.cjs');

// 값을 받는 pr merge 옵션 (긴 이름과 gh 의 한 글자 이름)
const LONG = new Set(['--repo', '--subject', '--body', '--body-file', '--author-email', '--match-head-commit', '--allow-paths']);
const SHORT = { R: '--repo', t: '--subject', b: '--body', F: '--body-file', A: '--author-email' };

function stop(code, message) {
  console.error(message);
  process.exit(code);
}

/** `pr merge` 뒤 인자 → 확인에 쓸 값과 gh 로 넘길 인자 */
function parseMerge(args) {
  const o = { numbers: [], pins: [], pass: [] };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    let name = null;
    let value;
    const used = [a];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      name = eq < 0 ? a : a.slice(0, eq);
      if (eq >= 0) value = a.slice(eq + 1);
      if (name === '--auto') stop(1, '머지하지 않았다: --auto 는 나중에 올라온 커밋까지 합칠 수 있어 쓰지 않는다');
    } else if (a.length > 1 && a.startsWith('-')) {
      // -sR o/n, -Ro/n, -R=o/n
      const at = [...a].findIndex((c, k) => k > 0 && SHORT[c]);
      if (at > 0) {
        name = SHORT[a[at]];
        if (at + 1 < a.length) value = a.slice(at + 1).replace(/^=/, '');
      }
    } else {
      o.numbers.push(a);
    }
    if (LONG.has(name) && value === undefined && i + 1 < args.length) {
      i += 1;
      value = args[i];
      used.push(value);
    }
    if (name === '--match-head-commit') o.pins.push(value || '');
    else if (name === '--allow-paths') o.allow = value;
    else o.pass.push(...used);
    if (name === '--repo') o.repo = value;
  }
  return o;
}

/** 확인을 통과하면 gh 로 넘길 인자를 돌려준다. 아니면 여기서 끝낸다. */
function pinned(args) {
  const o = parseMerge(args);
  if (o.numbers.length !== 1 || !/^\d+$/.test(o.numbers[0])) stop(1, '머지하지 않았다: PR 번호 하나를 숫자로 준다 (pr merge <번호>)');
  let res;
  try {
    const { check } = require('./verify-seal.cjs');
    const { root } = require('../lib/config.cjs').loadConfig();
    // 실패해도 계속한다. 비교를 못 하면 STALE_HEAD 로 막힌다
    spawnSync('git', ['fetch', '-q', 'origin'], { cwd: root, stdio: 'ignore', timeout: 60000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } });
    res = check({ pr: o.numbers[0], repo: o.repo, allow: o.allow, cwd: root });
  } catch (e) {
    stop(2, `머지하지 않았다: 증명을 확인하지 못했다. ${e.message}`);
  }
  const bad = res.results.filter((x) => !x.ok);
  if (bad.length) stop(1, ['머지하지 않았다: 지금 PR 의 증명이 유효하지 않다.', ...bad.map((x) => `  ${x.code} ${x.reason}`)].join('\n'));
  if (o.pins.some((p) => p.toLowerCase() !== res.head)) stop(1, `머지하지 않았다: --match-head-commit 값이 지금 PR head ${res.head} 와 다르다`);
  return ['pr', 'merge', '--match-head-commit', res.head, ...o.pass];
}

let argv = process.argv.slice(2);
if (argv[0] === 'pr' && argv[1] === 'merge') argv = pinned(argv.slice(2));
const r = ghSpawn(argv, { cwd: process.cwd(), stdio: 'inherit' });
if (r.error) console.error(r.error.code === 'ENOENT' ? 'gh 를 찾을 수 없다' : r.error.message);
process.exit(r.status === null ? 1 : r.status);
