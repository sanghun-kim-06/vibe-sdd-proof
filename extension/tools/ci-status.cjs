#!/usr/bin/env node
// PR 의 CI 결과를 기다려 요약한다 — 최종 기준은 CI (로컬 공통 검사는 빠른 미리보기).
//
//   node tools/ci-status.cjs [--pr <번호|브랜치>] [--wait <초, 기본 900>] [--interval <초, 기본 20>]
//
// exit 0 = 모두 통과 · 1 = 실패 있음 · 2 = CI 를 읽지 못함 (통과가 아니다) · 3 = 이 PR 에 CI 가 없음 · 4 = 기다리다 시간 초과
// CI 와 브랜치 보호(필수 체크)는 개발자가 GitHub 에서 관리한다. 이 도구는 읽기만 한다.
const { loadConfig } = require('../lib/config.cjs');
const { ghSpawn } = require('../lib/gh.cjs');

function arg(name, d) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : d;
}

const cfg = loadConfig();
const pr = arg('pr', null);
const waitSec = Number(arg('wait', 900));
const interval = Number(arg('interval', 20)) * 1000;

function read() {
  const r = ghSpawn(['pr', 'checks', ...(pr ? [pr] : []), '--json', 'name,state,bucket,link,workflow'], { cwd: cfg.root });
  const text = `${r.stdout || ''}${r.stderr || ''}`;
  if (/no checks reported/i.test(text)) return { none: true, list: [] };
  // 검사 목록을 실제로 받았을 때만 결과로 본다. gh 없음 · 로그인 안 됨 · GitHub 아닌 원격은 stdout 이 비어 온다.
  // 종료 코드로 가르지 않는다 — gh 는 목록을 주면서도 실패 · 대기 중인 검사 때문에 0 이 아닐 수 있다.
  try {
    const list = JSON.parse(r.stdout);
    if (Array.isArray(list) && list.length) return { none: false, list };
  } catch {}
  if (r.error) return { error: r.error.code === 'ENOENT' ? 'gh 를 찾을 수 없다' : r.error.message };
  return { error: text.trim().split('\n').slice(-2).join(' ') || `gh 가 검사 목록을 주지 않았다 (exit ${r.status})` };
}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

(async () => {
  const until = Date.now() + waitSec * 1000;
  let last;
  for (;;) {
    last = read();
    if (last.error) {
      console.error(`CI 확인 실패: ${last.error}`);
      process.exit(2);
    }
    if (last.none) {
      console.log('CI 없음 — 이 PR 에 돌아가는 검사가 없다 (개발자가 .github/workflows 를 두면 PR 마다 돈다)');
      process.exit(3);
    }
    const pending = last.list.filter((c) => c.bucket === 'pending');
    if (!pending.length) break;
    if (Date.now() > until) {
      console.log(`CI 기다림 시간 초과 (${waitSec}초) — 아직 ${pending.length}개 진행 중: ${pending.map((c) => c.name).join(', ')}`);
      process.exit(4);
    }
    await sleep(interval);
  }
  const fail = last.list.filter((c) => c.bucket === 'fail' || c.bucket === 'cancel');
  const pass = last.list.filter((c) => c.bucket === 'pass');
  const skip = last.list.filter((c) => c.bucket === 'skipping');
  console.log(`CI ${fail.length ? '❌' : '✅'} 통과 ${pass.length}/${last.list.length}${skip.length ? ` · 건너뜀 ${skip.length}` : ''}${fail.length ? ` · 실패: ${fail.map((c) => c.name).join(', ')}` : ''}`);
  for (const c of fail) console.log(`  - ${c.name}: ${c.link}`);
  process.exit(fail.length ? 1 : 0);
})();
