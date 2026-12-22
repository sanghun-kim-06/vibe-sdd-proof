# vibe-setup — Claude Code · Cursor

`SKILL.md` 의 절 번호를 그대로 쓴다.

## 0. 배포본

Claude Code와 Cursor에서는 플러그인 루트(`P`)와 각 호스트의 스킬 경로를 쓴다.

## 1. 도구

준비물 스크립트를 실행한다. Windows에서는 `P/install/check.ps1`, macOS · Linux · Git Bash에서는 `bash "P/install/check.sh"`를 쓴다. git, gh, Node.js 18 이상, uv와 GitHub 로그인 상태를 확인한다. 빠진 준비물이 있으면 설치 명령을 안내한다. Windows에서는 사용자가 원하면 `check.ps1 -Install`로 준비할 수 있다. 브라우저는 웹 화면 증명을 쓰는 경우에 확인한다.

## 2. Spec Kit

- `.specify/`와 해당 호스트의 `speckit-*` 스킬이 있으면 초기화를 건너뛴다. 새로 설치할 때는 해당 호스트의 통합 키를 지정한다. Claude Code에서의 예시는 `uvx --from git+https://github.com/github/spec-kit.git specify init --here --force --non-interactive --integration claude`다. 이후 같은 CLI를 확장 등록에도 사용한다.

## 2-2. pstack (없으면 묻고 설치)

- 이 세션의 스킬 목록에 pstack 의 `correct` · `setup-pstack` 이 보이면 `[setup] pstack 감지 — 교정은 pstack correct 로` 한 줄. 끝.
- 없으면 묻는다 (AskUserQuestion):
  - 질문: «교정(같은 실수를 검사로 막기)을 더 잘 해 주는 pstack 플러그인이 없어. 설치할까?»
  - 선택지: `설치 (추천)` — 교정 · 모델 설정 도구가 생긴다 / `그냥 진행` — vibe 간이 교정으로 돈다.
- `설치` 면 이 세션과 **같은 설정 폴더**에 깐다 (`CLAUDE_CONFIG_DIR` 가 있으면 그 폴더 — 워커가 다른 설정 폴더로 뜨면 그 폴더에서 setup 을 다시 돌려야 한다고 한 줄 알린다):
  1. `claude plugin marketplace add cursor/plugins` (이미 있으면 넘어감)
  2. `claude plugin install pstack@cursor-plugins`
  3. 실패하면 오류 한 줄과 위 두 명령을 보여 주고 `그냥 진행` 으로 이어 간다 — setup 을 멈추지 않는다.
  4. 성공하면 `[setup] pstack 설치 — 새 대화부터 보인다. 모델 설정은 /setup-pstack` 한 줄.
- `그냥 진행` 이면 `[setup] pstack 없음 — 교정은 vibe 간이 절차로` 한 줄.
- Cursor 에서는 설치 명령을 실행하지 않는다. 마켓플레이스에서 pstack 을 추가하라고 한 줄 안내만 한다.

## 3. Git · GitHub

- `git rev-parse --show-toplevel` 이 실패하면 `git init` 할지 묻는다.
- `git remote -v` 가 비면: `gh repo create <이름> --private|--public --source . --push` 할지 묻는다. 공개 범위는 사용자가 고른다. 동의 없이 만들지 않는다.
- 기본 브랜치(`git symbolic-ref refs/remotes/origin/HEAD`)를 `worktree.base` 기본값으로.

## 4-0. 워커 · 새 세션

아래 `workers` 값은 `vibe.config.local.json` 에 적는다.

- Cursor 는 조용히 건너뛴다. Claude Code 는 `hc --help` 가 되면 Herdr 워커 질문을, 안 되면 새 세션 질문을 묻는다. 둘 다 묻지 않는다.
- Herdr 워커 질문: «기능마다 별도 터미널에서 Claude Code 를 하나씩 띄워 동시에 진행할까요?»
  - `네 — 기능마다 워커 (추천)` → `workers.enabled: true`, `workers.mode: "worktree"`. 워커 본체 모델 `workers.model` 은 `sonnet`, 바꿀 때만 묻는다. 추천 이유: 기능마다 새 대화에서 시작해 앞 기능의 맥락이 섞이거나 쌓이지 않는다.
  - `아니요 — 이 대화에서` → `workers.enabled: false`
- 새 세션 질문: «기능마다 새 세션에서 진행할까요?»
  - `네 — 기능마다 새 세션 (추천)` → `workers.enabled: true`, `workers.mode: "session"`. 앱에 새 세션을 여는 도구가 있으면 vibe 가 직접 열고, 없으면 붙여 넣을 인계 글을 준다.
  - `아니요 — 이 대화에서` → `workers.enabled: false`
- 저장된 선택이 있으면 그 선택지를 첫 번째에 놓고 «현재 설정» 이라고 표시한다. 질문을 건너뛰면 저장된 값을 유지하고, 저장된 값이 없으면 꺼진 상태로 둔다.
- Herdr 워커를 켜면 worktree 가 꼭 필요하다. `worktree.enabled` 가 `false` 면 프로젝트 지침에 worktree 만드는 방법이 있는지 확인하고, 없으면 `true` 로 바꿀지 묻는다. `git rev-parse --verify <worktree.base>^{commit}` 이 실패하면 선택은 저장하되, 기준 커밋이 생길 때까지 워커를 띄울 수 없다고 알린다.

## 5-1. 모델 (c) 역할에 모델을 붙인다

- `claude-code`: 프리셋 그대로 — large `opus/opus/sonnet` · medium `opus/sonnet/haiku` · small `sonnet/haiku/haiku`. 값은 `opus|sonnet|haiku|fable|inherit`.
- `cursor`: 서브에이전트(Task)에 넘길 수 있는 **모델 slug 를 이 세션에서 감지**한다. 그게 믿을 수 있는 출처다. Cursor 가 모델 목록 API · CLI 를 주면 그걸 우선. 감지가 안 되면 사용자에게 쓸 수 있는 slug 를 붙여 달라고 한다. **확인하지 않은 slug 는 절대 쓰지 않는다** (GPT · Gemini · Composer 등 이름을 추측해 적지 않는다).
  - 감지 목록을 `models.available` 에 적는다.
  - 예산에 맞춰 역할마다 하나씩 고른다: judgment = 가장 강한 추론 모델(높은 effort), build = 코드에 강한 중간 모델, run = 가장 싸고 빠른 모델. 벤더는 섞어도 된다.
  - `inherit`(메인 채팅 모델) · `auto`(Cursor 자동) 는 언제든 쓸 수 있다.

## 6. 쓰기

- 라우팅 줄들을 `CLAUDE.md` 에도 추가한다. Cursor 를 쓰면 `.cursor/rules/vibe.mdc` 에도.
- 교정 규칙 표는 `CLAUDE.md` (없으면 `AGENTS.md`)에 쓴다.
