---
name: vibe-setup
description: vibe-sdd-proof 온보딩. 도구 확인 · Spec Kit 설치 · GitHub 레포 · 폴더 구조 · 서버/DB 설정을 묻고 vibe.config.json 을 쓴 뒤 끝까지 한 번 돌려 본다. "/vibe-setup", "vibe 세팅", "처음 설정" 에 쓴다. 다시 돌려도 기존 선택은 유지한다.
---

# vibe-setup

`P` = 이 플러그인 루트 (`${CLAUDE_PLUGIN_ROOT}`). 프로젝트 루트에서 진행한다.

감지 → 질문 → 쓰기 → 검증. 이미 정해진 값은 현재값으로 보여 주고 바꿀 때만 묻는다.
질문은 AskUserQuestion, 한 번에 최대 4개. 단계마다 한 줄 상태: `[setup] <단계> ok|건너뜀|막힘 — …`

## 1. 도구

| 도구 | 확인 | 없을 때 |
|---|---|---|
| git | `git --version` | 설치 안내 후 멈춤 |
| gh | `gh auth status` | `gh auth login` 안내 (사용자가 직접) |
| node ≥ 18 | `node --version` | 설치 안내 후 멈춤 |
| uv | `uv --version` | `https://docs.astral.sh/uv/` 설치 안내 |

설치는 대신 하지 않는다. 안내만.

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

## 2-2. pstack (있으면 씀)

- 이 세션의 스킬 목록에 pstack 의 `correct` · `setup-pstack` 이 보이면 `[setup] pstack 감지 — 교정은 pstack correct 로` 한 줄.
- 없으면 `[setup] pstack 없음 — 교정은 vibe 간이 절차로` 한 줄. 설치는 권하기만 한다.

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

## 5. 서버 · DB (해당 없으면 비워 둠)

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
- `P/templates/rules/routing.md` 한 줄을 `CLAUDE.md` 와 `AGENTS.md` 에 추가 (이미 있으면 생략, 기존 내용은 지우지 않음). Cursor 를 쓰면 `.cursor/rules/vibe.mdc` 에도.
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

3. 화면 증명을 쓰면 브라우저 하나를 실제로 띄워 본다 (drive 와 같은 `loadChromium().launch()` — 내장 chromium 이 없으면 chrome → msedge 로 스스로 바꾼다). 셋 다 없으면 `npx playwright install chromium` 안내.

끝 줄 (확장을 이번에 새로 설치했으면 둘째 줄 필수):

```text
[setup] ok — 이제 «이런 기능 만들어줘» 라고 말하면 된다
[setup] 새로 설치한 명령(speckit-vibe-*)은 지금 열린 대화엔 안 보일 수 있어 — 새 대화(또는 에디터 다시 열기)에서 시작해 줘
```
