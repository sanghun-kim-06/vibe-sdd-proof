#!/usr/bin/env node
// PM 대화에서 사용자가 직접 한 답의 원문을 보인다. 승인인지는 부른 대화가 판단한다.
//
//   node tools/relay.cjs --session <PM 세션 id> --feature <NNN-slug> [--json]
//
// 종료: 0 = 찾음, 1 = 그 기능에 대한 사람의 답 없음, 2 = 사용법 · 기록 파일 없음
const { findReply } = require('../lib/relay.cjs');

const rest = process.argv.slice(2);
function arg(name) {
  const i = rest.indexOf(`--${name}`);
  const v = i >= 0 ? rest[i + 1] : null;
  return v && !v.startsWith('--') ? v : null;
}
const ASK = '승인으로 치지 않는다. 사용자에게 직접 묻는다';
const clip = (s) => (s.length > 200 ? `${s.slice(0, 200)}…` : s);

try {
  const [session, feature] = [arg('session'), arg('feature')];
  if (!session || !feature) throw new Error('사용: node tools/relay.cjs --session <PM 세션 id> --feature <NNN-slug> [--json]');
  const r = findReply({ session, feature });
  if (!r) {
    console.error(`[vibe ${feature}] 에 대한 사람의 답이 없다 — ${ASK}`);
    process.exitCode = 1;
  } else if (rest.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(`사용자가 답한 시각: ${r.at}\n\n=== 사용자가 본 것 ===\n${r.shown}\n\n=== 사용자가 한 말 ===\n${r.said}`);
    if (r.later.length) {
      console.log('\n=== 그 뒤에 한 말 (최근 5개, 다른 기능 이야기일 수 있다) ===');
      r.later.slice(-5).forEach((l) => console.log(`- ${l.at}  ${clip(l.text)}`));
    }
  }
} catch (e) {
  console.error(`${e.message || e} — ${ASK}`);
  process.exitCode = 2;
}
