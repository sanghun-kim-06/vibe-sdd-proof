---
name: vibe-setup
description: vibe-sdd-proof 온보딩. 도구 확인 · Spec Kit 설치 · GitHub 레포 · 폴더 구조 · 서버/DB 설정 · 헌법(프로젝트 원칙) 을 묻고 vibe.config.json 을 쓴 뒤 끝까지 한 번 돌려 본다. "/vibe-setup", "vibe 세팅", "헌법", "처음 설정" 에 쓴다. 다시 돌려도 기존 선택은 유지한다.
---

# vibe-setup

`P`는 vibe 배포본의 루트다. 찾는 법은 호스트 파일 0.

감지 → 질문 → 쓰기 → 검증. 이미 정해진 값은 현재값으로 보여 주고 바꿀 때만 묻는다.
질문은 현재 호스트의 질문 도구로 한 번에 최대 4개. 도구가 없으면 채팅으로 묻고 답을 기다린다. 단계마다 한 줄 상태: `[setup] <단계> ok|건너뜀|막힘 — …`

**개발자가 아닌 사람도 끝까지 가게 한다.**
- 기술 질문(서버 명령 · 포트 · 헬스체크 · 테스트 리포트 · 의존성 설치)마다 첫 선택지는 **«모르겠어요 — 알아서 (추천)»**. 고르면 `node "P/extension/scripts/detect.cjs" --json` 의 값을 쓰고, `notes` 를 쉬운 말 한 줄씩으로 알린다.
- 질문 문장은 화면에서 생기는 일로 쓴다. 예: «앱을 켜는 명령» (O) · «server.start» (X). 설정 키 이름은 괄호로만.
- 감지도 못 하는 칸은 비워 두고 «나중에 개발자가 채울 칸» 으로 표시. 멈추지 않는다.

**호스트 파일.** 시작할 때 지금 호스트의 파일 하나만 읽는다 — Codex는 `hosts/codex.md`, Claude Code · Cursor는 `hosts/claude-code-cursor.md`. 아래의 «호스트 파일 N» 은 그 파일의 같은 번호 절이다.

## 0. 대상 프로젝트와 배포본

1. 사용자가 지정한 프로젝트 폴더에서 진행한다. 경로가 주어지지 않았으면 현재 작업 위치에서 프로젝트가 명확한지 확인한다. Git 프로젝트는 저장소 루트와 기본 브랜치를 확인한다. Unity는 `Assets`, `Packages`, `ProjectSettings`가 들어 있는 폴더를 찾는다. 여러 프로젝트가 한 Git 저장소에 있고 대상이 모호하면 저장소 전체와 개별 프로젝트 중 적용 범위를 확인한다. 홈 폴더나 여러 프로젝트가 모인 폴더에 임의로 설치하지 않는다.
2. 배포본 루트 `P` 찾기와 vibe 스킬 연결은 호스트 파일 0.

## 1. 도구

호스트 파일 1.

## 2. Spec Kit

- 초기화와 통합 추가는 호스트 파일 2.
- Windows에서 uv 캐시 잠금이 발생하면 별도 임시 폴더를 `UV_CACHE_DIR`로 지정해 재시도한다.

## 2-1. vibe 확장 (증명 도구)

- **기존 Git 저장소에서는 기본 브랜치의 원본 작업 폴더에서 설치 · 업데이트한다.** 기능 브랜치나 linked worktree에서는 기본 브랜치 쪽에 설치하도록 안내한다.
- 설치 · 업데이트 뒤엔 `.specify/` 의 설치 파일과 호스트별 Spec Kit 스킬을 기본 브랜치에 커밋할지 묻는다. 진행 중인 기능 worktree는 기본 브랜치에서 설치 파일을 받도록 안내한다.
- `.specify/extensions/vibe/extension.yml`의 버전이 배포본과 같고, 해당 호스트의 스킬 4개와 아래 훅 5개가 있으면 확장 등록을 건너뛴다.
- 배포본과 버전이 다르거나 확장 스킬·훅이 빠졌으면 1절에서 확인한 CLI로 `specify extension add --dev "P/extension" --force` 를 실행한다.
- 확인: `.specify/extensions.yml` 의 hooks 에 `after_specify` · `after_clarify` · `after_plan` · `after_tasks` · `after_implement` → `speckit.vibe.*` 가 있다.
- 이후 모든 도구는 프로젝트 안 `X = .specify/extensions/vibe` 에서 부른다 (플러그인 경로가 바뀌어도 안전).
- 호스트 파일 2-1 이 있으면 그 확인도 함께 한다.

## 2-2. pstack

호스트 파일 2-2.

## 2-3. 헌법 (프로젝트 원칙)

`constitution.md` «정하기» 를 따른다 (이 스킬 폴더).

## 3. Git · GitHub

호스트 파일 3.

## 4. 폴더 · worktree

`P/templates/vibe.config.json` 기본값을 보여 주고 바꿀 것만 묻는다.

- `specsDir` (Spec Kit 기본 `specs`)
- `featuresDir` · `drivesDir` · `evidenceDir`
- `worktree.enabled` · `worktree.root` (기본 `../{repo}-{NNN}`) · `worktree.branch`
- `worktree.setup` — 새 worktree 에서 의존성 설치 (예: `npm ci`, `uv sync`). worktree 엔 node_modules 같은 무시 파일이 없다.

## 4-0. 워커 (선택)

호스트 파일 4-0. 호스트 파일에 없으면 건너뛴다.

워커 선택은 사람마다 다르므로 원본 저장소의 프로젝트 루트에 있는 `vibe.config.local.json`에 적는다. 공유 `vibe.config.json`의 `workers`는 고치지 않는다. 현재값은 `node "P/extension/tools/workers.cjs"`로 본다. 이미 공유 파일에서 켜져 있으면 그 값이 팀 기본값이고, 끄고 싶은 사람은 개인 파일에 `false`를 적는다.

## 4-1. 앱이 없을 때 (빈 저장소)

`Assets`, `Packages`, `ProjectSettings`가 들어 있는 Unity 프로젝트는 기존 앱으로 처리하고 4-2로 넘어간다. 그 외에는 `detect.cjs --json`의 `app`이 `false`일 때 묻는다: «아직 앱이 없어요. 기본 웹 앱 뼈대로 시작할까요?»
- **뼈대로 시작 (추천)** → `P/templates/starter/` 를 프로젝트 루트로 복사 (이미 있는 파일은 덮어쓰지 않음) → `npm install` → `npx vitest run` 통과 확인 → 이 뼈대에 맞는 설정(`starter/vibe.config.json`)을 쓴다. 앞 절에서 정한 워커 설정은 개인 파일에 그대로 둔다. 5 를 건너뛴다.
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

- **Unity:** `ProjectSettings/ProjectVersion.txt`가 있는 프로젝트는 기본으로 NUnit XML과 게임 화면 PNG 수집용 drive를 만든다. 기존 Unity 테스트 실행 명령을 `proof.prepare`에 연결할 때는 결과를 실행별 증거 폴더에 저장한다. Unity WebGL의 브라우저 증명 경로를 쓰고 싶으면 `unity.enabled: false`로 설정한다. 입력과 예시는 배포본 `templates/unity/README.md`를 참고한다.
- 웹 화면이 있는 앱인가? 없으면 서버 · playwright 단계 건너뜀 (SC 는 test 로만 증명).
- `server.start` — 포트는 `{port}` 또는 env `PORT` 로 받게. 예: `npm run dev -- --port {port}`
- `server.healthz` · `server.portBase` · `server.forbiddenPorts` (이미 쓰는 포트)
- `db.name` · `db.create` · `db.migrate` · `db.seed` — `{NNN}` `{db}` 치환
- 테스트 리포트: vitest `--reporter=json --outputFile=<testReports.vitest>`, pytest `pytest-json-report --json-report-file=<testReports.pytest>`. 이 명령을 `proof.prepare` 에 넣으면 증명 hook 이 drive 전에 순서대로 돌린다. 예: `["npx vitest run --reporter=json --outputFile=verify-out/sc-vitest.json"]`
- playwright 가 프로젝트에 없으면 `npm i -D playwright && npx playwright install chromium` 안내

## 5-1. 모델

`node "P/extension/tools/models.cjs" --table` 로 현재값을 보여 준다.

**(a) 호스트.** 지금 돌고 있는 곳으로 정한다 — Claude Code면 `claude-code`, Cursor면 `cursor`, Codex면 `codex` 다. `models.host` 에 적는다. 공유 설정에 이미 다른 호스트가 적혀 있으면 덮어쓰지 말고, 이 절의 `models` 값을 모두 `vibe.config.local.json` 에 적는다.

**(b) 예산을 묻는다** (지금 값에 «현재» 표시):

- `large — 판단 · 구현 최상급, 실행 중간`
- `medium — 판단 최상급, 구현 중간, 실행 가벼운 모델` (기본)
- `small — 판단 중간, 구현 · 실행 가벼운 모델`

**(c) 역할에 모델을 붙인다.** 호스트 파일 5-1.

**(d) 표로 보여 주고 확인받는다.** 역할 / 모델 / 이유. 바꿀 역할이 있으면 감지된 목록 + `inherit` · `auto` 중에서 고르게 한다. 확정되면 `models.judgment|build|run` 에 적는다.

## 6. 쓰기

- 프로젝트 루트 `vibe.config.json` (있으면 바뀐 키만 갱신)
- 개인 설정 `vibe.config.local.json` (4-0 이나 5-1 에서 적을 것이 있을 때만, 바뀐 키만 갱신). 적을 수 있는 칸은 `workers` 와 `models` 뿐이고, 다른 칸이 있으면 도구가 오류를 낸다.
- `P/templates/rules/routing.md` 의 라우팅 줄들을 `AGENTS.md` 에 추가 (한 줄씩, 이미 있는 줄은 생략, 기존 내용은 지우지 않음). 호스트 파일 6 에 적힌 파일에도.
- `.gitignore` 에 `evidenceDir` 와 `vibe.config.local.json` 추가. 호스트 파일 6 에 적힌 줄도.
- 교정 규칙 표 (쓸 파일은 호스트 파일 6):

  ```markdown
  ## 규칙 ↔ 막는 곳

  사람이 한 번 고쳐 준 실수는 다음엔 구조가 막는다. 같은 지적을 받으면 이 표에 줄을 더하고 막는 검사를 만든다.

  | 규칙 | 막는 곳 |
  |---|---|
  ```

## 7. 검증

호스트 파일 7 의 확인도 함께 한다.

1. `node "P/extension/scripts/self-test.cjs"` — 임시 폴더에서 scaffold → TODO 상태 judge FAIL → 채운 뒤 judge PASS 를 확인하고 지운다.
2. 서버가 설정돼 있으면 `node "P/extension/scripts/bootstrap.cjs" launch --number 999 --slug setup-check --no-worktree` → `doctor --number 999` → `cleanup --number 999`.
3. 헌법을 채웠으면 남은 플레이스홀더가 0 인지 `constitution.md` 의 grep 으로 확인한다.
4. 화면 증명을 쓰면 브라우저 하나를 실제로 띄워 본다 (drive 와 같은 `loadChromium().launch()` — 내장 chromium 이 없으면 chrome → msedge 로 스스로 바꾼다). 셋 다 없으면 `npx playwright install chromium` 안내.

끝 줄 (확장을 이번에 새로 설치했으면 둘째 줄 필수):

```text
[setup] ok — 이제 «이런 기능 만들어줘» 라고 말하면 된다
[setup] 새로 설치한 명령(speckit-vibe-*)은 지금 열린 대화엔 안 보일 수 있어 — 새 대화(또는 에디터 다시 열기)에서 시작해 줘
```
