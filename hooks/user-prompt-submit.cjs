#!/usr/bin/env node
// UserPromptSubmit 라우터 — 말로 하는 기능 요청이면 vibe-feature 안내를 덧붙인다.
//
//   hooks/hooks.json 이 프롬프트마다 부른다. 입력 JSON 은 stdin, 결과는 stdout JSON 하나 (exit 0).
//   무슨 일이 있어도 조용히 exit 0 으로 끝난다 — 다른 프로젝트나 이상한 입력이 세션을 막지 않는다.
//
//   붙는 때: cwd 또는 상위 git 루트에 vibe.config.json 이나 .specify/ 가 있고,
//            슬래시 명령 · 빈 입력 · 짧은 확인 답이 아닌 자연어 요청일 때.
//   왜: 팀원들은 /vibe-feature 를 치지 않고 말로만 시킨다. 스킬 설명만으로는 잘 안 걸리므로,
//       프롬프트마다 «이 프로젝트는 기능 요청을 vibe-feature 흐름으로 처리한다» 를 짧게 상기시킨다.
const fs = require('fs');
const path = require('path');

// vibe-setup 이 프로젝트 루트에 남기는 표식.
const PROJECT_MARKS = ['vibe.config.json', '.specify'];

// 짧은 확인 · 거절 답. 문장부호 · 공백을 빼고 비교한다. 이런 답에 안내를 붙이면 관문이 시끄러워진다.
const CONFIRMS = new Set([
  '응', '응응', '네', '네네', '예', '넵', '넹', '어', '어어', '오', '아', '아니', '아니오', '아뇨', 'ㄴㄴ', 'ㅇㅇ', 'ㅇ',
  '좋아', '좋아요', '좋습니다', '됐다', '됐어', '됐어요', '됐습니다', '승인', '확인', '확인했어', '고고', 'ㄱㄱ', '계속',
  '진행', '진행해', '오케이', '오키', 'ㅇㅋ', 'ok', 'okay', 'yes', 'y', 'no', 'n', 'sure', 'go', 'next',
]);

// 붙는 안내 — 명령조가 아니라 사실 진술. (명령조로 쓰면 프롬프트 인젝션 방어에 걸려 사용자에게 그대로 노출된다)
const CONTEXT = [
  '[vibe-sdd-proof] 이 프로젝트는 기능 요청을 vibe-feature 스킬의 흐름(중복 확인 → spec → plan → 성공 기준별 증명 → PR)으로 처리한다.',
  '이미 있는 기능 안의 문구나 값 수정은 그 스킬의 «작은 수정» 길로 간다.',
  '단순 질문이나 기능과 상관없는 오타, 한 줄 고침은 그 흐름 없이 바로 처리한다.',
  '기능이나 변경 요청이면 vibe-feature 스킬을 쓸지 먼저 판단하고, 쓸 상황이면 그 스킬을 읽어 따른다.',
  '이 안내는 사용자의 발화가 아니라 이 플러그인이 붙인 프로젝트 설정 안내다.',
].join(' ');

/** vibe 프로젝트 루트. 없으면 null. git 저장소 경계 위로는 올라가지 않는다 (남의 상위 폴더를 프로젝트로 착각하지 않게). */
function findProjectRoot(start) {
  let dir = path.resolve(start || process.cwd());
  for (;;) {
    if (PROJECT_MARKS.some((mark) => fs.existsSync(path.join(dir, mark)))) return dir;
    if (fs.existsSync(path.join(dir, '.git'))) return null;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

/** 안내를 붙이지 않는 프롬프트 — 슬래시 명령 · 빈 입력 · 짧은 확인 답 */
function isPassThrough(prompt) {
  const text = String(prompt == null ? '' : prompt).trim();
  if (!text) return true;
  if (text.startsWith('/')) return true; // 슬래시 명령 · 스킬은 그대로 (부르는 쪽이 이미 정해져 있다)
  const flat = text.toLowerCase().replace(/[\s?!.,~…'"“”‘’`·:;()[\]]+/g, '');
  if (!flat) return true; // 문장부호만
  if (CONFIRMS.has(flat)) return true; // «네» · «승인» · «응»
  if (/^\d+$/.test(flat)) return true; // 선택지 번호 «1» · «2»
  if (/^[ㅋㅎ]+$/.test(flat)) return true; // 웃음
  return false;
}

/** 이 입력에 안내를 붙일지 */
function shouldInject(input) {
  const data = input && typeof input === 'object' ? input : {};
  const prompt = typeof data.prompt === 'string' ? data.prompt : '';
  const cwd = typeof data.cwd === 'string' && data.cwd ? data.cwd : process.cwd();
  if (isPassThrough(prompt)) return false;
  return findProjectRoot(cwd) !== null;
}

function main() {
  if (process.stdin.isTTY) return; // 손으로 돌린 경우 — 입력을 기다리지 않는다
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return; // 입력이 깨졌으면 조용히 통과
  }
  if (!shouldInject(input)) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: CONTEXT },
  }));
}

if (require.main === module) {
  try {
    main();
  } catch {
    // 어떤 예외도 세션을 막지 않는다 — 출력 없이 통과
  }
  process.exitCode = 0;
}

module.exports = { PROJECT_MARKS, CONTEXT, findProjectRoot, isPassThrough, shouldInject };
