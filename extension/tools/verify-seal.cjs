#!/usr/bin/env node
// 증명이 «지금 코드» 의 것인지 확인한다 — 낡은 증명(증명 뒤 코드가 더 바뀜)만 막는다.
//
//   node tools/verify-seal.cjs --pr <번호> [--repo owner/name] [--specs NNN-slug] [--json] [--allow-paths specs/INDEX.md,...]
//
// PR 댓글의 표식 `<!-- vibe-proof:NNN-slug head=<커밋 SHA> -->` 에서 증명한 커밋을 꺼내 지금 PR head 와 비교한다.
//   같다, 또는 그 사이 바뀐 파일이 허용 경로뿐이면 OK.
//   NO_MARKER = 증명 댓글 표식이 없다 · NO_SEAL = 표식에 head 가 없다(옛 형식) · STALE_HEAD = 증명 뒤 코드가 바뀌었다
// 위조는 막지 않는다 — 댓글을 손으로 써도 SHA 만 맞으면 통과한다. README «봉인» 참고.
//
// 종료: 0 = 모두 유효 · 1 = 무효 있음 · 2 = 도구 오류(gh · 인자 · 네트워크 — 증명이 틀렸다는 뜻이 아님)
// 허용 경로(lib/seal.cjs — publish-report 와 같은 목록): 파일 경로 그대로, 또는 `/` 로 끝나면 그 폴더 아래 전부. 기본 specs/INDEX.md
const { loadConfig } = require('../lib/config.cjs');
const { ghSpawn } = require('../lib/gh.cjs');
const { DEFAULT_ALLOW, pathAllowed, changedBetween } = require('../lib/seal.cjs');

const MARKER = /<!--\s*vibe-proof:(\S+?)(?:\s+head=([0-9a-fA-F]{7,40}))?\s*-->/g;

/** 댓글 본문들 → { specs: { head|null } } (같은 기능이 여럿이면 마지막 댓글이 이긴다) */
function markersFrom(comments) {
  const found = new Map();
  for (const c of comments) {
    for (const m of String(c.body || '').matchAll(MARKER)) found.set(m[1], m[2] ? m[2].toLowerCase() : null);
  }
  return found;
}

function verify({ headRefOid, comments, specs, allow = DEFAULT_ALLOW, cwd }) {
  const head = String(headRefOid || '').toLowerCase();
  const markers = markersFrom(comments);
  const want = specs ? [specs] : [...markers.keys()];
  if (!want.length) return [{ specs: null, ok: false, code: 'NO_MARKER', reason: '증명 보고서 댓글(vibe-proof 표식)이 없다 — run-proof 뒤 publish-report 로 올린다' }];

  return want.map((s) => {
    if (!markers.has(s)) return { specs: s, ok: false, code: 'NO_MARKER', reason: `${s} 증명 보고서 댓글(vibe-proof 표식)이 없다` };
    const sealed = markers.get(s);
    if (!sealed) return { specs: s, ok: false, code: 'NO_SEAL', reason: `${s} 증명 표식에 head 가 없다(옛 형식) — publish-report 로 다시 올린다` };
    if (head.startsWith(sealed) || sealed.startsWith(head)) return { specs: s, ok: true, code: 'OK', sealed, head, reason: '증명한 커밋 = 지금 PR head' };
    const files = changedBetween(cwd, sealed, head);
    if (!files) return { specs: s, ok: false, code: 'STALE_HEAD', sealed, head, reason: `증명한 커밋 ${sealed.slice(0, 7)} 에서 지금 head ${head.slice(0, 7)} 까지 비교 못 함 (rebase · force push 이거나 CI 체크아웃이 얕다: fetch-depth: 0) — 증명을 다시 돌린다` };
    const outside = files.filter((f) => !pathAllowed(f, allow));
    if (outside.length) return { specs: s, ok: false, code: 'STALE_HEAD', sealed, head, changed: outside, reason: `증명(${sealed.slice(0, 7)}) 뒤 코드가 바뀌었다 — 허용 밖 파일 ${outside.length}개: ${outside.slice(0, 3).join(', ')} · 증명을 다시 돌린다` };
    return { specs: s, ok: true, code: 'OK', sealed, head, reason: `증명(${sealed.slice(0, 7)}) 뒤 바뀐 것은 허용 경로뿐 (${files.join(', ') || '없음'})` };
  });
}

/** PR 을 읽어 확인한다 → { head(전체 SHA), results }. 읽지 못하면 던진다. `allow` 는 «a,b» 문자열. tools/gh.cjs 의 pr merge 도 쓴다. */
function check({ pr, repo, specs, allow, cwd }) {
  const r = ghSpawn(['pr', 'view', pr, ...(repo ? ['--repo', repo] : []), '--json', 'headRefOid,comments'], { cwd });
  let data;
  try {
    data = JSON.parse(r.stdout || '');
  } catch {
    data = null;
  }
  if (!data || !data.headRefOid) throw new Error(`PR 읽기 실패 (gh): ${((r.stderr || r.stdout || String(r.error || '')).trim().split('\n').slice(-2).join(' ')) || 'gh 없음?'}`);
  const list = allow ? allow.split(',').map((x) => x.trim()).filter(Boolean) : DEFAULT_ALLOW;
  const results = verify({ headRefOid: data.headRefOid, comments: data.comments || [], specs, allow: list, cwd });
  return { head: String(data.headRefOid).toLowerCase(), results };
}

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : null;
}

function main() {
  const pr = arg('pr');
  if (!pr) {
    console.error('사용: node tools/verify-seal.cjs --pr <번호> [--repo o/n] [--specs NNN-slug] [--json] [--allow-paths a,b]');
    process.exit(2);
  }
  const cfg = loadConfig();
  let results;
  try {
    ({ results } = check({ pr, repo: arg('repo'), specs: arg('specs'), allow: arg('allow-paths'), cwd: cfg.root }));
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
  const ok = results.every((x) => x.ok);
  if (process.argv.includes('--json')) console.log(JSON.stringify({ ok, features: results }, null, 2));
  else for (const x of results) console.log(x.ok ? `SEAL OK ${x.specs} — ${x.reason}` : `SEAL FAIL ${x.specs || '-'} ${x.code} — ${x.reason}`);
  process.exit(ok ? 0 : 1);
}

if (require.main === module) main();

module.exports = { verify, check, markersFrom, pathAllowed };
