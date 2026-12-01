---
name: vibe-setup
description: vibe-sdd-proof 온보딩. 도구 확인 · Spec Kit 설치 · GitHub 레포 · 폴더 구조 · 서버/DB 설정 · 헌법(프로젝트 원칙) 을 묻고 vibe.config.json 을 쓴 뒤 끝까지 한 번 돌려 본다. "/vibe-setup", "vibe 세팅", "헌법", "처음 설정" 에 쓴다. 다시 돌려도 기존 선택은 유지한다.
---

# vibe-setup

`P` = 이 플러그인 루트 (`${CLAUDE_PLUGIN_ROOT}`). 프로젝트 루트에서 진행한다.

감지 → 질문 → 쓰기 → 검증. 이미 정해진 값은 현재값으로 보여 주고 바꿀 때만 묻는다.
질문은 AskUserQuestion, 한 번에 최대 4개. 단계마다 한 줄 상태: `[setup] <단계> ok|건너뜀|막힘 — …`

**개발자가 아닌 사람도 끝까지 가게 한다.**
- 기술 질문(서버 명령 · 포트 · 헬스체크 · 테스트 리포트 · 의존성 설치)마다 첫 선택지는 **«모르겠어요 — 알아서 (추천)»**. 고르면 `node "P/extension/scripts/detect.cjs" --json` 의 값을 쓰고, `notes` 를 쉬운 말 한 줄씩으로 알린다.
- 질문 문장은 화면에서 생기는 일로 쓴다. 예: «앱을 켜는 명령» (O) · «server.start» (X). 설정 키 이름은 괄호로만.
- 감지도 못 하는 칸은 비워 두고 «나중에 개발자가 채울 칸» 으로 표시. 멈추지 않는다.

## 1. 도구

먼저 준비물 스크립트를 돌린다 (설치는 안 하고 표만 낸다):
- Windows: `powershell -ExecutionPolicy Bypass -File "P/install/check.ps1"`
- macOS · Linux · Git Bash: `bash "P/install/check.sh"`

| 도구 | 없을 때 |
|---|---|
| git · node ≥ 18 · uv · gh | 스크립트가 낸 설치 명령을 보여 준다. Windows 면 «한 번에 설치할까?» 를 묻고, 응이면 사용자에게 `check.ps1 -Install` 을 **직접** 실행하게 안내한다 (대신 설치하지 않는다) |
| GitHub 로그인 | `gh auth login` 을 사용자가 직접 (브라우저 로그인) |
| 브라우저 | 없어도 진행. 화면 증명 때 Chrome/Edge 또는 `npx playwright install chromium` |

빠진 것이 있으면 여기서 멈추고, 채운 뒤 `/vibe-setup` 을 다시 부르라고 한다.

## 2. Spec Kit

- `.specify/` 와 `/speckit-*` 스킬이 있으면 건너뜀.
- 없으면 동의를 받고:
  `uvx --from git+https://github.com/github/spec-kit.git specify init --here --force --non-interactive --integration claude`
  (Windows 는 `--script ps` 또는 Git Bash 면 `--script sh`)
- Windows 에서 `pywin32 … os error 32` 나 uv 캐시 lock 대기가 나면: 별도 캐시로 다시 — `UV_CACHE_DIR=<임시폴더> uvx …`
- 옛 문서의 `--ai claude` 는 지금 Spec Kit 에 없다.

## 2-1. vibe 확장 (증명 도구)

- **기본 브랜치(main)에서만 설치 · 업데이트한다.** 지금 브랜치가 기본 브랜치가 아니거나 linked worktree 안이면 멈추고 «main 에서 다시 실행해 줘» — 기능 브랜치마다 따로 설치하면 PR 이 add/add 충돌난다 (출시 전 `ship-check` 가 막는다).
- 설치 · 업데이트 뒤엔 확장 파일(`.specify/extensions*`, `.claude/skills/speckit-vibe-*`)만 커밋할지 묻고, 진행 중인 기능 브랜치에는 «main 을 받아 확장 파일을 맞추라» 고 알린다.
- `.specify/extensions/vibe/extension.yml` 이 있고 버전이 `P/extension/extension.yml` 과 같으면 건너뜀.
- 없거나 낮으면: `uvx --from git+https://github.com/github/spec-kit.git specify extension add --dev "P/extension" --force`
- 확인: `.specify/extensions.yml` 의 hooks 에 `after_specify` · `after_clarify` · `after_plan` · `after_tasks` · `after_implement` → `speckit.vibe.*` 가 있다.
- 이후 모든 도구는 프로젝트 안 `X = .specify/extensions/vibe` 에서 부른다 (플러그인 경로가 바뀌어도 안전).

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

## 2-3. 헌법 (프로젝트 원칙)

`.specify/memory/constitution.md` 는 이 프로젝트의 모든 기능이 따를 원칙이다. 비워 두면 매 기능마다 같은 것을 다시 정하고, 채워 두면 plan · tasks 가 그 기준으로 판단한다.
어려운 문서가 아니다 — **예시 하나 고르고 네 가지만 답하면 1분**이다.

**비었는지 본다**

- 파일이 없거나, 아래 grep 이 «비어 있음» 이면 비어 있다: `[PROJECT_NAME]` · `[PRINCIPLE_1_NAME]` 같은 대문자 플레이스홀더가 남아 있다는 뜻.

```bash
f=.specify/memory/constitution.md
if [ ! -f "$f" ] || grep -qE '\[[A-Z][A-Z_0-9]*\]' "$f"; then echo "비어 있음"; else echo "채워짐"; fi
```

- 채워져 있으면 질문하지 않는다. «헌법은 그대로 — 원칙 n개» 한 줄만 남긴다.
- 비어 있으면 **예시 표를 먼저 보여 준 뒤** 묻는다. 처음 듣는 사람은 무엇을 써야 하는지부터 막힌다.

**예시 (질문 앞에 그대로 붙인다)**

| 프로젝트 성격 | 원칙 예시 — 이름: 한 줄 |
|---|---|
| 웹 · 앱 서비스 | 사용자 먼저: 화면에 보이는 문구 · 상태를 먼저 정한다 · 작게 시작: 한 번에 한 기능 · 접근성: 키보드만으로 다 된다 · 필요한 것만: 지금 안 쓰는 건 안 넣는다 |
| 크리에이티브 · 전시 · 셰이더 | 60fps 사수: 그 아래로 떨어지면 머지 안 함 · 첫 화면: 3초 안에 뜬다 · 한 곳에서: 셰이더 · 에셋은 한 폴더에서만 고친다 · 현장 안전: 네트워크 없이 돈다 |
| CLI · 도구 | 한 가지 일만: 옵션을 늘리지 않는다 · 텍스트 입출력: stdin → stdout, 오류는 stderr · 되돌릴 수 있게: 덮어쓰기 전에 확인 · 가볍게: 의존성 0에 가깝게 |

**묻는다** — AskUserQuestion, 두 번에 나눠 (한 번에 최대 4개).

1라운드 — 프로젝트 성격 하나. 선택지 설명에 위 표의 예시 원칙을 한 줄로 붙인다.

| 선택지 | 설명에 붙일 것 |
|---|---|
| 웹 · 앱 서비스 | «사용자 먼저 · 작게 시작 · 접근성 · 필요한 것만» 같은 원칙으로 채운다 |
| 크리에이티브 · 전시 · 셰이더 | «60fps · 첫 화면 3초 · 한 곳에서 · 현장 안전» 같은 원칙으로 채운다 |
| CLI · 도구 | «한 가지 일만 · 텍스트 입출력 · 되돌릴 수 있게 · 가볍게» 같은 원칙으로 채운다 |
| 지금은 건너뛰기 (기능부터) | 헌법 없이 시작. 첫 기능을 만들 때 한 번 다시 묻는다 |

2라운드 — 네 개 (사용자가 고른 성격의 예시를 각 선택지 설명에 넣는다, «예시 그대로» 를 추천으로).

| 질문 | 선택지 |
|---|---|
| 핵심 가치 · 품질 원칙 | 예시 그대로 (추천) / 예시에서 몇 개만 / 내가 쓸게 |
| 절대 금지선 (이건 깨면 안 된다) | 예시 그대로 / 내가 쓸게 — 예: 웹 «확인 없이 데이터 지우는 변경 금지», 전시 «프레임 떨어지는 셰이더 머지 금지», CLI «확인 없이 파일 덮어쓰기 금지» |
| 기술 · 성능 기준 | 예시 그대로 / 숫자만 바꿔서 — 예: 웹 «LCP 2.5초 · 접근성 AA», 전시 «60fps · 첫 프레임 3초», CLI «시작 100ms · 의존성 0» |
| 변경 · 개정 방식 | 말할 때만 (추천): 원칙 추가 = MINOR, 문구 수정 = PATCH, 원칙을 뒤집거나 없앰 = MAJOR + 사용자 승인 / 내가 정할게 |

**채운다** — 답을 받으면 `speckit-constitution` 절차 그대로. 사용자에게 `/speckit-constitution` 을 치라고 하지 않는다 — Skill 로 부르거나 `.claude/skills/speckit-constitution/SKILL.md` 를 읽고 네가 한다.

1. `.specify/scripts/bash/resolve-template.sh constitution-template --json` 로 활성 템플릿을 받는다. 실패하면 멈추고 오류를 보여 준다 (한 겹만으로 채우지 않는다).
2. 답을 원칙 3~5개로 적는다: 이름 한 줄 + 선언문(MUST · SHOULD) + 이유 한 줄. 제목의 `[PROJECT_NAME]` 은 레포 · 프로젝트 이름으로. 성격에 맞는 섹션 2개(예: «기술 기준» · «작업 방식»)와 Governance(개정 절차 · 버전 규칙 · 준수 확인)도 채운다.
3. 맨 위에 `<!-- Sync Impact Report -->` 주석 — 버전 1.0.0(첫 제정), Ratified · Last Amended 는 오늘(YYYY-MM-DD).
4. `.specify/memory/constitution.md` 에 덮어쓴다. `.specify/templates/*` 는 건드리지 않는다.
5. 남은 플레이스홀더 0 을 위 grep 으로 확인. 끝에 한 줄: `[setup] 헌법 ok — 원칙 n개 · v1.0.0`. 커밋은 사용자가 말할 때만, 메시지 제안 `docs: adopt project constitution v1.0.0`.

**건너뛰면** — 파일을 만들지도 고치지도 않는다. `[setup] 헌법 건너뜀 — 첫 기능 만들 때 다시 물어봄` 한 줄. 묻지 않고 넘어가지 않는다(한 번은 물어야 채울 기회가 생긴다).

## 3. GitHub · 레포

- `git rev-parse --show-toplevel` 이 실패하면 `git init` 할지 묻는다.
- `git remote -v` 가 비면: `gh repo create <이름> --private|--public --source . --push` 할지 묻는다. 공개 범위는 사용자가 고른다. 동의 없이 만들지 않는다.
- 기본 브랜치(`git symbolic-ref refs/remotes/origin/HEAD`)를 `worktree.base` 기본값으로.

## 4. 폴더 · worktree

`P/templates/vibe.config.json` 기본값을 보여 주고 바꿀 것만 묻는다.

- `specsDir` (Spec Kit 기본 `specs`)
- `featuresDir` · `drivesDir` · `evidenceDir`
- `worktree.enabled` · `worktree.root` (기본 `../{repo}-{NNN}`) · `worktree.branch`
- `worktree.setup` — 새 worktree 에서 의존성 설치 (예: `npm ci`, `uv sync`). worktree 엔 node_modules 같은 무시 파일이 없다.

## 4-1. 앱이 없을 때 (빈 저장소)

`detect.cjs --json` 의 `app` 이 `false` 면 묻는다: «아직 앱이 없어요. 기본 웹 앱 뼈대로 시작할까요?»
- **뼈대로 시작 (추천)** → `P/templates/starter/` 를 프로젝트 루트로 복사 (이미 있는 파일은 덮어쓰지 않음) → `npm install` → `npx vitest run` 통과 확인 → 이 뼈대에 맞는 설정(`starter/vibe.config.json`)을 그대로 쓴다. 5 를 건너뛴다.
  - 뼈대: `server.js`(env PORT · `/healthz` · `public/` 정적 파일) · vitest · playwright · 기본 테스트 1개. 프레임워크 없음 — 기능을 만들며 필요하면 plan 에서 정한다.
- **이미 쓸 기술이 정해져 있어요** → 무엇인지 한 줄 받아 헌법 · 첫 plan 에 넘기고 5 로.

## 4-2. 공통 검사 (린트 · 타입 · 전체 테스트 · 빌드)

검사 규칙은 **개발자가 관리하는 곳**(package.json 스크립트 · Makefile · CI)에 그대로 둔다. vibe 는 그 명령을 **가리키기만** 한다 — 목록을 여기서 다시 만들지 않는다.

- `detect.cjs --json` 의 `config.checks` 를 보여 준다. 묶음 스크립트(`verify` · `check` · `ci`)가 있으면 그것 하나, 없으면 `lint` · `typecheck` · `test` · `build` 를 찾은 만큼. CI 워크플로가 돌리는 명령도 `notes` 로 같이 보여 준다 (서로 맞는지).
- 묻는다: «이 검사들을 기능마다 자동으로 돌릴까요?» — «그대로 (추천)» / «개발자가 정할게요 (비워 둠)» / «직접 고칠게». 비개발자면 첫째.
- 아무것도 없으면 비워 둔다: «공통 검사 없음 — 개발자가 `verify` 같은 스크립트를 두면 다음 /vibe-setup 에서 잡는다». 대신 만들지 않는다.
- 동작 (사용자에게 한 줄로): 증명 때마다 돌고, **base 에서도 실패하던 것은 표시만** 하고 막지 않는다. 이번 기능이 새로 깨뜨린 것만 막는다. PR 을 만든 뒤에는 CI 결과를 기다려 알려 준다.
- CI 와 브랜치 보호(필수 체크)는 개발자가 GitHub 에서 정한다 — vibe 는 읽기만.

## 5. 서버 · DB (해당 없으면 비워 둠)

질문마다 «모르겠어요 — 알아서 (추천)» 를 첫 선택지로 (값은 detect.cjs).

- 화면이 있는 앱인가? 없으면 서버 · playwright 단계 건너뜀 (SC 는 test 로만 증명).
- `server.start` — 포트는 `{port}` 또는 env `PORT` 로 받게. 예: `npm run dev -- --port {port}`
- `server.healthz` · `server.portBase` · `server.forbiddenPorts` (이미 쓰는 포트)
- `db.name` · `db.create` · `db.migrate` · `db.seed` — `{NNN}` `{db}` 치환
- 테스트 리포트: vitest `--reporter=json --outputFile=<testReports.vitest>`, pytest `pytest-json-report --json-report-file=<testReports.pytest>`. 이 명령을 `proof.prepare` 에 넣으면 증명 hook 이 drive 전에 순서대로 돌린다. 예: `["npx vitest run --reporter=json --outputFile=verify-out/sc-vitest.json"]`
- playwright 가 프로젝트에 없으면 `npm i -D playwright && npx playwright install chromium` 안내

## 5-1. 모델

`node "P/extension/tools/models.cjs" --table` 로 현재값을 보여 준다.

**(a) 호스트.** 지금 돌고 있는 곳으로 정한다 — Claude Code 면 `claude-code`, Cursor 면 `cursor`. `models.host` 에 적는다.

**(b) 예산을 묻는다** (지금 값에 «현재» 표시):

- `large — 판단 · 구현 최상급, 실행 중간`
- `medium — 판단 최상급, 구현 중간, 실행 가벼운 모델` (기본)
- `small — 판단 중간, 구현 · 실행 가벼운 모델`

**(c) 역할에 모델을 붙인다.**

- `claude-code`: 프리셋 그대로 — large `opus/opus/sonnet` · medium `opus/sonnet/haiku` · small `sonnet/haiku/haiku`. 값은 `opus|sonnet|haiku|fable|inherit`.
- `cursor`: 서브에이전트(Task)에 넘길 수 있는 **모델 slug 를 이 세션에서 감지**한다. 그게 믿을 수 있는 출처다. Cursor 가 모델 목록 API · CLI 를 주면 그걸 우선. 감지가 안 되면 사용자에게 쓸 수 있는 slug 를 붙여 달라고 한다. **확인하지 않은 slug 는 절대 쓰지 않는다** (GPT · Gemini · Composer 등 이름을 추측해 적지 않는다).
  - 감지 목록을 `models.available` 에 적는다.
  - 예산에 맞춰 역할마다 하나씩 고른다: judgment = 가장 강한 추론 모델(높은 effort), build = 코드에 강한 중간 모델, run = 가장 싸고 빠른 모델. 벤더는 섞어도 된다.
  - `inherit`(메인 채팅 모델) · `auto`(Cursor 자동) 는 언제든 쓸 수 있다.

**(d) 표로 보여 주고 확인받는다.** 역할 / 모델 / 이유. 바꿀 역할이 있으면 감지된 목록 + `inherit` · `auto` 중에서 고르게 한다. 확정되면 `models.judgment|build|run` 에 적는다.

## 6. 쓰기

- 프로젝트 루트 `vibe.config.json` (있으면 바뀐 키만 갱신)
- `P/templates/rules/routing.md` 의 라우팅 줄들을 `CLAUDE.md` 와 `AGENTS.md` 에 추가 (한 줄씩, 이미 있는 줄은 생략, 기존 내용은 지우지 않음). Cursor 를 쓰면 `.cursor/rules/vibe.mdc` 에도.
- `.gitignore` 에 `evidenceDir` 추가
- `CLAUDE.md` (없으면 `AGENTS.md`) 에 교정 규칙 표가 없으면 만든다:

  ```markdown
  ## 규칙 ↔ 막는 곳

  사람이 한 번 고쳐 준 실수는 다음엔 구조가 막는다. 같은 지적을 받으면 이 표에 줄을 더하고 막는 검사를 만든다.

  | 규칙 | 막는 곳 |
  |---|---|
  ```

## 7. 검증

1. `node "P/extension/scripts/self-test.cjs"` — 임시 폴더에서 scaffold → TODO 상태 judge FAIL → 채운 뒤 judge PASS 를 확인하고 지운다.
2. 서버가 설정돼 있으면 `node "P/extension/scripts/bootstrap.cjs" launch --number 999 --slug setup-check --no-worktree` → `doctor --number 999` → `cleanup --number 999`.
3. 헌법을 채웠으면 남은 플레이스홀더가 0 인지 같은 grep 으로 확인한다.
4. 화면 증명을 쓰면 브라우저 하나를 실제로 띄워 본다 (drive 와 같은 `loadChromium().launch()` — 내장 chromium 이 없으면 chrome → msedge 로 스스로 바꾼다). 셋 다 없으면 `npx playwright install chromium` 안내.

끝 줄 (확장을 이번에 새로 설치했으면 둘째 줄 필수):

```text
[setup] ok — 이제 «이런 기능 만들어줘» 라고 말하면 된다
[setup] 새로 설치한 명령(speckit-vibe-*)은 지금 열린 대화엔 안 보일 수 있어 — 새 대화(또는 에디터 다시 열기)에서 시작해 줘
```
