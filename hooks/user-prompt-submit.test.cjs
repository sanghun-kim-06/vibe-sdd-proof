#!/usr/bin/env node
// UserPromptSubmit 라우터 셀프 테스트 — 임시 폴더에서, 브라우저 없이.
//   무엇을 고정하나: vibe 프로젝트에서만 붙고 · 슬래시 명령 · 확인 답 · 빈 입력은 통과하고 ·
//   어떤 입력에도 exit 0 이며 · 붙을 때 stdout 은 JSON 한 덩어리뿐이다.
//
//   node hooks/user-prompt-submit.test.cjs
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, 'user-prompt-submit.cjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-hook-'));
let failed = 0;

function expect(label, cond) {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${label}`);
  if (!cond) failed++;
}

function mk(dir) {
  fs.mkdirSync(path.join(tmp, dir), { recursive: true });
  return path.join(tmp, dir);
}

/** 훅을 실제로 띄운다 — stdin 에 JSON, 프로세스 cwd 는 cwd (입력의 cwd 와 따로 둘 수 있다) */
function run(input, cwd = tmp) {
  return spawnSync(process.execPath, [SCRIPT], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    cwd,
    encoding: 'utf8',
  });
}

function ask(prompt, cwd) {
  return run({ hook_event_name: 'UserPromptSubmit', session_id: 'test', cwd, prompt });
}

/** 붙었으면 hookSpecificOutput, 안 붙었으면 null */
function attached(res) {
  if (!res.stdout) return null;
  try {
    return JSON.parse(res.stdout).hookSpecificOutput || null;
  } catch {
    return 'JSON 아님';
  }
}

const vibe = mk('vibe-proj');
fs.writeFileSync(path.join(vibe, 'vibe.config.json'), '{}');
fs.mkdirSync(path.join(vibe, 'src', 'app'), { recursive: true });

const specifyOnly = mk('specify-only');
fs.mkdirSync(path.join(specifyOnly, '.specify'), { recursive: true });

const plain = mk('plain-proj');
fs.mkdirSync(path.join(plain, '.git'), { recursive: true });

// vibe 설정은 상위에, 그 안에 다른 git 저장소 — 남의 프로젝트로 넘어가지 않는다
const outer = mk('outer');
fs.writeFileSync(path.join(outer, 'vibe.config.json'), '{}');
const innerRepo = path.join(outer, 'repo');
fs.mkdirSync(path.join(innerRepo, '.git'), { recursive: true });

try {
  // ── 붙는 때
  const hit = ask('여기에 필터 추가해줘', vibe);
  const out = attached(hit);
  expect('vibe 프로젝트 + 기능 요청 → 안내가 붙는다', out && out.hookEventName === 'UserPromptSubmit');
  expect('안내에 vibe-feature 스킬 이름이 들어 있다', out && /vibe-feature/.test(out.additionalContext));
  expect('안내는 작은 수정 · 단순 질문 제외를 말한다', out && /작은 수정/.test(out.additionalContext) && /단순 질문/.test(out.additionalContext));
  expect('안내는 명령조가 아니라 사실 진술이다', out && /다\.$/.test(out.additionalContext.trim()) && !/(하세요|하십시오|해라|반드시)/.test(out.additionalContext));
  expect('stdout 은 JSON 한 덩어리 (앞뒤 잡음 · 개행 없음)', /^\{.*\}$/.test(hit.stdout) && !hit.stdout.includes('\n'));
  expect('exit 0', hit.status === 0);

  expect('하위 폴더에서 쳐도 상위 vibe.config.json 을 찾는다', !!attached(ask('새 화면 하나 만들어봐', path.join(vibe, 'src', 'app'))));
  expect('.specify/ 만 있어도 vibe 프로젝트다', !!attached(ask('로그인 붙여서 내보내기 만들어줘', specifyOnly)));
  expect('입력에 cwd 가 없으면 프로세스 cwd 를 본다', !!attached(run({ hook_event_name: 'UserPromptSubmit', prompt: '기능 추가하자' }, vibe)));
  expect('«이런 기능 가능?» 같은 질문형 요청에도 붙는다', !!attached(ask('이런 기능 가능해?', vibe)));
  expect('긴 프롬프트도 그대로 붙는다', !!attached(ask('요구사항입니다. '.repeat(200), vibe)));

  // ── 통과하는 때 (stdout 이 비어야 한다 — UserPromptSubmit 은 stdout 평문도 컨텍스트로 넣는다)
  const passes = [
    ['비-vibe 폴더', ask('필터 추가해줘', plain)],
    ['상위 vibe 프로젝트 안의 다른 git 저장소', ask('필터 추가해줘', innerRepo)],
    ['슬래시 명령 /vibe-setup', ask('/vibe-setup', vibe)],
    ['슬래시 명령 /speckit.specify 인자', ask('/speckit.specify 새 기능', vibe)],
    ['빈 프롬프트', ask('', vibe)],
    ['공백만', ask('   ', vibe)],
    ['«네»', ask('네', vibe)],
    ['«응»', ask('응', vibe)],
    ['«승인»', ask('승인', vibe)],
    ['«됐다~»', ask('됐다~', vibe)],
    ['«OK!»', ask('OK!', vibe)],
    ['선택지 번호 «1»', ask('1', vibe)],
    ['«1번» 아닌 «1» 만 (숫자)', ask(' 2 ', vibe)],
    ['«ㅇㅇ»', ask('ㅇㅇ', vibe)],
  ];
  for (const [label, res] of passes) {
    expect(`${label} → 아무것도 붙이지 않는다`, res.stdout === '' && res.status === 0);
  }

  // ── 깨진 입력에도 안전하다
  const broken = run('{ 이건 JSON 이 아니다', vibe);
  expect('깨진 JSON → 조용히 exit 0 · 출력 없음', broken.status === 0 && broken.stdout === '');
  const empty = run('', vibe);
  expect('stdin 이 비어 있음 → 조용히 exit 0', empty.status === 0 && empty.stdout === '');
  const weird = run(JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 12345, cwd: 7 }), vibe);
  expect('prompt · cwd 타입이 이상해도 exit 0', weird.status === 0 && weird.stdout === '');
  const noPrompt = run(JSON.stringify({ hook_event_name: 'UserPromptSubmit', cwd: vibe }), vibe);
  expect('prompt 키가 없으면 출력 없음', noPrompt.status === 0 && noPrompt.stdout === '');
  const goneCwd = run({ hook_event_name: 'UserPromptSubmit', cwd: path.join(tmp, '없는폴더'), prompt: '만들어줘' });
  expect('없는 폴더를 가리켜도 exit 0 · 출력 없음', goneCwd.status === 0 && goneCwd.stdout === '');

  // ── 모듈로 부를 때 (같은 규칙을 라우터가 직접 쓴다)
  const router = require(SCRIPT);
  expect('findProjectRoot — vibe 루트', router.findProjectRoot(path.join(vibe, 'src')) === vibe);
  expect('findProjectRoot — 남의 저장소에서는 null', router.findProjectRoot(innerRepo) === null);
  expect('isPassThrough — 기능 요청은 통과시키지 않는다', router.isPassThrough('여기에 필터 추가해줘') === false);
  expect('isPassThrough — 슬래시 명령은 통과', router.isPassThrough('/vibe-feature') === true);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(failed ? `hook self-test FAIL ${failed}건` : 'hook self-test ok');
process.exit(failed ? 1 : 0);
