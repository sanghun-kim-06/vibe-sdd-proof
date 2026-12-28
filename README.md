# vibe-sdd-proof

말로 기능을 요청하면 SDD(spec → plan → tasks → implement)를 끝까지 돌리고,
spec 의 성공 기준(SC)마다 자동 테스트로 증명한 **보고서 한 장**을 내놓는 하네스.
사람은 보고서만 보고 판단한다.

> 상태: 0.11 — 검증 장치 잠그기 · Gitea 에 PR 올리기. 0.10 — Herdr 없이 기능마다 새 세션. 0.9 — 개인 설정 `vibe.config.local.json`. 0.8 — 말로만 시켜도 알아서 잡는 자동 트리거(Claude Code `UserPromptSubmit` 훅) · vibe-feature 트리거 문구 정리. 0.7 — 구현은 phase 마다 새 builder · Herdr 워커(선택). 0.6 — PR 본문 새 형식 · spec 관문의 «새로 생긴 말» 확인 · 봉인 기준을 «증명한 커밋» 으로. 0.5 — 증명 봉인(낡은 증명 막기). 0.4 — 공통 검사(린트 · 전체 테스트 · CI). 0.3 — 준비물 스크립트 · 설정 자동 감지 · 앱 뼈대 · PR 에 증명 보고서 댓글 · 작은 수정 경로.
>
> 필요: git · gh · node ≥ 18 · uv(Spec Kit). 화면 증명은 프로젝트에 playwright.

## 설치

### Codex

**프로젝트에서 `$project-setup`을 실행하면 공용 도구도 확인합니다.** 이미 `specify`가 작동하면 바로 프로젝트 설정으로 넘어갑니다. 설치가 필요한 경우에만 스킬이 아래 스크립트를 실행해 uv와 공용 Spec Kit CLI를 준비한 뒤, 같은 대화에서 설정을 이어갑니다. 별도 터미널에서 미리 준비할 때도 같은 스크립트를 사용합니다.

macOS · Linux

```bash
bash install/specify.sh
```

Windows PowerShell

```powershell
& .\install\specify.ps1
```

**프로젝트마다 한 번.** 대상 프로젝트를 Codex에서 열고 개인 스킬 `$project-setup`을 실행합니다. 이 스킬은 공용 `specify`를 재사용해 프로젝트의 Spec Kit 설정을 만들고 vibe 확장을 등록합니다. 개인 스킬 파일은 `install/project-setup/SKILL.md`에 있습니다. 개인 스킬 등록 전에는 배포본 루트에서 아래 명령으로 연결한 다음, 대상 프로젝트의 Codex에서 `$vibe-sdd-proof:vibe-setup`을 선택해도 됩니다.

```bash
node install/codex.cjs "/path/to/project"
```

Node.js 18 이상은 vibe 도구 실행에 필요합니다. 로컬 초기화는 GitHub 연결 없이 진행할 수 있으며, GitHub CLI와 로그인은 PR을 만들 때 확인합니다. 기존 Spec Kit 프로젝트에는 `specify integration install codex`로 통합을 추가합니다. 다른 호스트가 기본 통합이면 `specify integration use codex`로 Codex를 선택한 뒤 확장 스킬을 등록합니다.

- `$vibe-sdd-proof:vibe-feature`는 기능을 명세하고 성공 기준별 증명 보고서를 만듭니다.
- `$vibe-sdd-proof:vibe-doctor`는 Spec Kit와 증명 도구의 설치 상태를 점검합니다.
- `$vibe-sdd-proof:vibe-research`는 `docs/research/`에 조사 결과를 정리합니다.

설치 스크립트는 대상 프로젝트의 `.agents/skills/vibe-*`에 배포본의 스킬을 가리키는 로컬 링크를 만듭니다. Codex CLI 0.174.0의 스킬 목록에 표시되는 이름은 `vibe-sdd-proof:vibe-setup`처럼 `vibe-sdd-proof:`가 붙은 형태입니다. 설정 과정에서 로컬 링크 네 개를 `.gitignore`에 추가합니다. 팀원마다 스크립트를 실행합니다. Spec Kit가 설치한 `speckit-*`와 `.specify/extensions/vibe/`는 프로젝트의 기본 브랜치에서 관리합니다. `$vibe-sdd-proof:vibe-setup`에서 설치한 스킬이 목록에 안 보이면 Codex 대화를 새로 엽니다.

Codex는 기본적으로 판단, 구현, 실행 역할에 현재 세션 모델을 사용합니다. 역할별 모델을 지정하려면 `models.host`를 `codex`로 설정하고, 세션에서 사용할 수 있는 모델 ID를 확인해 `models.available`과 해당 역할에 넣습니다.

### Claude Code

0. 준비물 확인 (설치는 안 하고 표만 — 빠진 것과 설치 명령을 알려 준다):

```powershell
irm https://raw.githubusercontent.com/sanghun-kim-06/vibe-sdd-proof/main/install/check.ps1 | iex
```

```bash
curl -fsSL https://raw.githubusercontent.com/sanghun-kim-06/vibe-sdd-proof/main/install/check.sh | bash
```

Windows 에서 빠진 것을 한 번에 설치하려면 내려받아 `check.ps1 -Install` (winget). GitHub 로그인은 직접 `gh auth login`.

1. Claude Code:

```text
/plugin marketplace add sanghun-kim-06/vibe-sdd-proof
/plugin install vibe-sdd-proof
```

그다음 프로젝트에서 한 번:

```text
/vibe-setup
```

도구 확인 · Spec Kit 설치 · GitHub 레포 · 폴더 · 서버/DB 를 묻고 `vibe.config.json` 을 쓴다.
기술 질문마다 **«모르겠어요 — 알아서»** 를 고르면 프로젝트를 읽어 채운다 (`detect.cjs`: 서버 명령 · 테스트 리포트 · 의존성 설치 · playwright). 빈 저장소면 **앱 뼈대**(`templates/starter`: 서버 · `/healthz` · vitest · playwright)로 시작할지 묻는다.
같이 프로젝트 **헌법(원칙)** 도 정한다 — 웹·앱 / 전시·셰이더 / CLI 성격별 예시와 쉬운 질문 4개로 1분. 건너뛰어도 되고, 비워 두면 첫 기능 때 한 번 다시 묻는다.
막히면 `/vibe-doctor`.

**말로만 시켜도 잡힙니다 (0.8).** 플러그인에 `hooks/hooks.json` 과 작은 라우터(`hooks/user-prompt-submit.cjs`)가 들어 있어, `/plugin update` 한 번이면 팀원 전원에게 적용됩니다. 프롬프트를 보낼 때마다:

- 프로젝트 루트(또는 상위 git 루트)에 `vibe.config.json` 이나 `.specify/` 가 없으면 아무것도 하지 않습니다. vibe 를 안 쓰는 프로젝트는 영향이 없습니다.
- `/vibe-setup` 같은 슬래시 명령, 빈 입력, «네» · «승인» · «1» 같은 짧은 확인 답은 그대로 통과합니다 (관문 답에 끼어들지 않습니다).
- 그 밖의 자연어 요청에는 «이 프로젝트는 기능 요청을 `vibe-feature` 흐름으로 처리한다» 는 안내 한 단락을 덧붙입니다. 명령조가 아니라 사실 진술이라 프롬프트 인젝션 방어에 걸리지 않고, 작은 수정과 단순 질문은 그 흐름 없이 바로 하라는 말도 함께 들어 있습니다. 스킬을 부를지는 그래도 모델이 판단합니다.
- 예외가 나도 `exit 0` 으로 조용히 넘어가고, 한 번에 100ms 안쪽입니다 (제한 10초). 끄고 싶으면 그 세션에서 `/hooks` 로 항목을 지웁니다.

## 쓰는 법

«이런 기능 만들어줘» 라고 말하면 `vibe-feature` 가:

0. 헌법(원칙)이 비어 있으면 성격별 예시 · 질문 4개로 한 번 묻는다 (건너뛰기 가능). «헌법 고치자» 면 `speckit-constitution` 절차로 버전을 올려 개정한다
1. 새 번호를 잡기 전에 중복·접점부터 — `specs/INDEX.md` · `docs/research/INDEX.md` 한 줄 목차를 읽고, 모자라면 일회용 `Explore` 1회(요약 2줄만 회수). 겹치면 worktree 를 만들기 전에 «기존 기능을 고칠까 / 새로 만들까» 를 묻는다. 조사해 둔 리서치 문서가 있으면 그 경로가 spec · plan 으로 바로 넘어간다
2. 기능 전용 worktree · DB · 포트를 잡고
3. Spec Kit: specify → clarify → plan → tasks → analyze → implement — 맥락이 이어지는 앞단(specify+clarify · tasks+analyze)은 한 judge 호출로 묶고, 구현(builder)과 검증(judge)은 나눈다
4. spec 의 SC 마다 증명 — `screen`(캡처) / `test`(Vitest·pytest·Unity NUnit) / `na`(spec 에 미리 표시한 것만)
5. 판정: SC 빠짐 · 수단 불일치 · 근거 없음이면 실패
6. 보고서 `index.html` — 맨 위 SC 표, 아래 캡처
7. «됐다» → `specs/INDEX.md` 한 줄 갱신 · 출시 전 검사(확장 파일 · 충돌) → 커밋 · push · PR (증명 · SC · 사람 확인을 본문에) → **증명 보고서를 PR 댓글로** (쉬운 말 요약 · SC 표 · 캡처 — 폰에서도 보임. 캡처는 같은 저장소 `vibe-proof` 브랜치), «머지해» → 머지

**작은 수정** — «버튼 문구만 바꿔줘» 처럼 이미 있는 기능 하나 안에서 끝나는 수정(문구 · 값 · 제한 · 스타일, 새 화면 · 데이터 없음, 파일 3개 안팎)은 짧은 길: 확인 한 번(바뀌는 SC 전/후) → 고침 → 그 기능의 SC 전부 다시 증명 → PR `fix(NNN)`. 머지된 기능이면 `fix/NNN-<이름>` 브랜치, PR 이 열려 있으면 그 브랜치에서. 하다가 범위를 벗어나면 멈추고 전체 길로 바꿀지 묻는다.

## Unity 증명

Unity 프로젝트에서는 NUnit 테스트 결과 XML과 게임 화면 PNG를 성공 기준으로 묶어 기존 HTML 보고서에 표시한다. 테스트 이름에 `SC_001` 또는 `[Category("SC-001")]`을 붙이고, 캡처는 `SC-001-menu.png`처럼 저장한다. 실행별 입력 폴더, 명령, PlayMode 캡처 코드는 [Unity 사용법](templates/unity/README.md)에 있다.

## 공통 검사 (린트 · 전체 테스트)

검사 규칙은 **개발자 몫** — package.json 스크립트 · Makefile · CI 등 원래 관리하던 곳에 둔다. vibe 는 `vibe.config.json` 의 `checks` 로 그 명령을 **가리키기만** 한다 (`"checks": "npm run verify"`).

| 누가 | 무엇을 |
|---|---|
| 개발자 | 검사 스크립트 · CI 워크플로 · 린트/테스트 규칙 · 브랜치 보호 |
| vibe | 증명 때 공통 검사를 돌리고, base 에서도 실패하던 것은 ⚠ 표시만, **새로 깨뜨린 것만** 막고 고친다. PR 뒤엔 CI 를 기다려 요약 |
| 비개발자 | 보고서의 «공통 검사 ✅» 만 본다 |

base 비교를 믿을 수 있게:

- base 가 **환경 탓**(명령 · 모듈 없음, 시간 초과)으로 실패하면 «base 비교 불가» 로 보고 새 실패로 친다. 이 결과는 캐시하지 않는다 — `worktree.setup` 을 채우면 바로 다시 돈다.
- 검사에 `report`(junit xml · pytest-json-report · vitest json 경로)를 주면 **실패한 테스트 이름 단위**로 비교한다. 없으면 검사 이름 단위로만 보고 «이름 단위 비교 불가» 를 표시한다.
  `{ "name": "pytest", "run": "pytest -q --junitxml=verify-out/junit.xml", "cwd": "api", "report": "verify-out/junit.xml" }`

worktree 끼리 DB 를 나누려면:

- `proof.prepare` · `checks` 명령에 `{db}` `{port}` `{NNN}` 을 쓸 수 있다 (bootstrap 상태에서 채움).
- `"proof": { "env": "server" }` 면 prepare · checks 가 `server.env`(치환된 `DATABASE_URL` 등) · `PORT` 를 물려받는다. 기본은 끔.
- `proof.prepare` 명령이 0 이 아닌 코드로 끝나거나 `proof.timeoutSec`(기본 900초)를 넘으면(자식 프로세스까지 끝낸다) 판정은 `JUDGE FAIL` 이다. 실패해도 괜찮은 명령은 prepare 에 넣지 않는다.

검사를 끄거나 약하게 만드는 변경(설정 파일 · `eslint-disable` · `@ts-ignore` · `noqa` · `.skip` · `.only`)은 출시 전 검사가 막고 «개발자 리뷰 필요» 로 PR 에 표시한다. 교정으로 생긴 규칙도 같은 표시로 개발자 리뷰를 거친다.

## 검증 장치 잠그기 (0.11)

구현하는 AI 가 채점 기준을 바꿔 통과하는 것을 막는다. 증명 전(`run-proof`)과 출시 전(`ship-check`)에 기준 브랜치 · 승인 기록과 비교한다.

| 바뀐 것 | 증명 때 | 출시 때 |
|---|---|---|
| `vibe.config.json` (`workers` · `models` · `glossary` · `researchDir` 은 자유) | FAIL | FAIL |
| 이 기능의 승인된 SC · FR | FAIL | FAIL |
| 다른 기능의 SC · FR, 기존 테스트의 기대값, 기존 테스트 파일 삭제 | 표시 | FAIL |
| `lock.paths` 에 적은 파일 (검사 명령이 부르는 스크립트 등, `/` 로 끝나면 폴더) | FAIL | FAIL |

사용자가 승인하면 `specs/<NNN>/approval.json` 에 항목마다 남고 PR 에 «개발자 확인 필요» 로 드러난다. 같은 파일이 또 바뀌면 다시 묻는다. 여러 기능을 PM 대화 하나에서 다룰 때는 그 창에서 한 승인도 똑같이 통한다. 기능 대화가 PM 대화의 기록에서 원문을 확인한다(`skills/vibe-feature/relay.md`). 지금 상태는 `node .specify/extensions/vibe/tools/lock.cjs check` 로 본다.

**못 막는 것.** 처음부터 허술한 새 테스트, 여러 줄로 쓴 기대값 표(바뀐 줄 수만 표시), AI 가 묻지 않고 부른 `approve`, AI 가 터미널에 표시 없이 입력한 글(기록에 사람의 글로 남는다), vibe 를 쓰지 않고 올린 변경. git 저장소가 아니면 비교하지 않고 그렇다고 알린다. 머지 자체를 막으려면 저장소의 브랜치 보호가 필요하다.

**올릴 때.** 0.10 이하에서 진행 중이던 새 기능은 승인 기록이 없어 증명이 한 번 멈춘다. 스펙을 다시 보이고 승인을 받으면 이어 간다.

## Gitea 에서 쓰기 (0.11)

`origin` 이 Gitea 주소면 PR 만들기, 증명 보고서 댓글, 봉인 확인, CI 읽기, 머지를 Gitea 에 한다. 설정할 것은 없고, 서버에 물어 스스로 고른다. GitHub 저장소는 전처럼 `gh` 를 쓴다.

- 로그인은 `git push` 할 때 git 에 저장된 것을 쓴다. 2단계 인증을 쓰는 계정은 비밀번호 대신 액세스 토큰으로 로그인해 둔다. 확인은 `node .specify/extensions/vibe/tools/gh.cjs auth status`.
- `origin` 은 http(s) 주소여야 한다. SSH 주소는 웹 주소와 로그인을 알 수 없어 대부분 되지 않는다.
- 머지는 증명 확인을 통과한 커밋이 PR 의 head 그대로일 때만 한다. 승인 수 같은 저장소 규칙을 건너뛰는 옵션은 없다.
- Gitea 1.27.3 에서 확인했다. GitLab 등 다른 서버는 지원하지 않는다.

## 봉인 (낡은 증명 막기)

증명 보고서 댓글은 표식에 **증명한 커밋**을 적는다: `<!-- vibe-proof:NNN-slug head=<커밋 SHA> -->`.

- **기준 커밋**(0.6.0). `run-proof` 가 증명을 시작하기 전 HEAD 를 `<evidenceDir>/<runId>/<feature>/seal.json` 에 남기고, `publish-report` 는 «댓글을 올리는 시점의 HEAD» 가 아니라 그 SHA 를 `head=` 에 쓴다. 0.5.0 은 올리는 시점 HEAD 를 적어서 «증명 → 코드 수정 · 커밋 → 댓글» 순서면 바뀐 코드가 봉인 안에 들어갔다.
- `publish-report` 는 증명한 SHA 와 지금 HEAD 사이에 허용 경로(기본 `specs/INDEX.md`) 밖 파일이 바뀌었으면 댓글을 달지 않고 «증명을 다시 돌려라» 를 알린다. `--allow-paths a,b` 로 `verify-seal` 과 같게 늘릴 수 있다.
- 거부하는 다른 경우: `seal.json` 이 없다(0.5 이하 보고서) · 증명할 때 이미 커밋 안 된 변경이 있었다 · 지금 커밋 안 된 변경이 있다.
- 허용 경로 목록과 비교 코드는 `extension/lib/seal.cjs` 한 곳이다. `publish-report` 와 `verify-seal` 이 같은 규칙인지 `scripts/self-test.cjs` 가 고정한다.

사용 프로젝트 CI 는 PR 에서 한 줄로 확인한다:

```bash
node .specify/extensions/vibe/tools/verify-seal.cjs --pr N [--repo owner/name] [--specs NNN-slug] [--json] [--allow-paths specs/INDEX.md,...]
```

PR 댓글의 표식에서 증명한 SHA 를 꺼내 지금 PR head 와 비교한다. 같거나, 그 사이 바뀐 파일이 허용 경로(기본 `specs/INDEX.md`, `/` 로 끝나면 폴더)뿐이면 OK. 종료 코드 0 = 모두 유효 · 1 = 무효 · 2 = 도구 오류(gh · 인자 · 네트워크). 무효 코드: `NO_MARKER`(표식 없음) · `NO_SEAL`(표식에 head 없음 — 0.4 이하 댓글) · `STALE_HEAD`(증명 뒤 코드가 바뀜 → 증명을 다시 돌린다). CI 체크아웃은 `fetch-depth: 0` 이어야 사이 변경을 볼 수 있다.

`tools/gh.cjs pr merge <번호>` 도 머지 전에 같은 확인을 하고, 통과한 커밋만 합친다. 저장소 웹 화면의 머지 버튼과 `gh` 를 직접 부르는 머지는 막지 못한다.

**막는 것 · 못 막는 것.** 막는 것은 «증명 뒤 코드가 더 바뀌었는데 옛 증명 댓글이 남아 통과» 하나뿐이다. **위조는 막지 않는다** — 표식에 SHA 만 맞춰 댓글을 손으로 써도 통과한다. 보고서 내용은 검증하지 않는다(번들 업로드 · judge 재실행 · 파일 해시 없음). 비공개 저장소에서 사람이 적고 서로 믿는 환경이면 충분하다는 판단이다. 위조까지 막아야 하면 CI 가 보고서 원본을 받아 판정을 다시 계산하는 방식이 다음 단계다.

**켜는 순서.** 0.5.0 부터 (0.6.0 도 같다 — 0.5 이하 보고서는 `seal.json` 이 없어 증명을 한 번 다시 돌려야 댓글이 올라간다). ① 플러그인 푸시 → ② 사용 프로젝트 main 에서 `/vibe-setup` 으로 확장 갱신 → ③ 그 뒤 CI 에서 봉인 검사를 켠다. ③ 이 ② 보다 먼저면 0.4 이하가 올린 댓글은 head 가 없어 전부 `NO_SEAL` 로 막힌다.

## PR 본문 형식 (0.6)

맨 위에 사람이 읽는 두 칸, 그 아래 `<details>` 안에 기계가 읽는 칸이다.

```text
## What changed          존댓말 3~6줄 · 첫 줄은 한 문장 요약 · 현장에서 바뀌는 것
## 확인해 주실 것        머지 전에 사람이 볼 것만 (없으면 «없습니다.»)
<details><summary>증명 · 기술 정보</summary>
  ## 증명               JUDGE PASS 줄 (CI 증명 관문이 읽는다 — 제목 · 줄 모양 고정)
  ## SC                 원문 + «쉽게: …» 긍정문
</details>
```

- 프로젝트에 `.github/pull_request_template.md` 가 있으면 그것을 따르고, 없을 때 쓰는 기본 형식은 `templates/pull_request_template.md`.
- 문체 규칙(`vibe-feature` «사람에게 보이는 글 문체»): 가운뎃점 대신 조사 · 괄호 한 겹 · 사람용 칸에 내부 용어 금지 · 용어집 말은 처음에 «쉬운 말(원래 용어)» · 존댓말. 증명 보고서 댓글의 머리말도 같은 문체다.

## 새로 생긴 말 확인 (spec 관문)

judge 가 specify+clarify 를 마치면 `tools/terms.cjs check` 로 spec 의 «» 말 중 용어집에 없는 것을 찾고, 그중 spec 에서 처음 정의된 상태 · 동작 이름을 `말 | 쉬운 풀이 제안` 으로 spec 관문에 함께 보인다. 사용자가 고르거나 바꾼 말로 spec 을 고치고, 확정된 말은 `terms.cjs add` 로 용어집에 «쉬운 풀이» 와 함께 한 줄 더한다.

- 용어집 경로는 `vibe.config.json` 의 `glossary` (기본 `docs/glossary.md`). 파일이 없으면 건너뛴다.
- 용어집 칸은 «말 | 쉬운 풀이 | 코드 이름». «현장 말» 칸은 두지 않는다.
- `check` 는 후보만 찾는다. 화면에 찍히는 문구와 새 용어를 가리는 것은 judge 몫이다.

## 입구와 속

| 층 | 무엇 | 누가 |
|---|---|---|
| **입구** (이 플러그인) | 말로 받기 · 단계 고르기 · 쉬운 질문과 확인 · 교정을 규칙으로 · 역할별 모델 | 사람은 명령어를 몰라도 된다 |
| **속** (Spec Kit + vibe 확장) | specify → … → implement 는 Spec Kit. SC 형식 확인 · drive 뼈대 · 판정 · 보고서는 vibe 확장이 Spec Kit hook 으로 자동 | Spec Kit 만 쓰는 사람도 확장만 설치해 쓸 수 있다 |

vibe 확장 hook: `after_specify` · `after_clarify` → SC 형식 확인, `after_plan` → 절대경로 확인, `after_tasks` → drive 뼈대 · 증거 phase · 절대경로 확인, `after_implement` → 판정 · 보고서.

Spec Kit 만 쓸 때: `specify extension add --dev <이 저장소>/extension`

## 리서치 (조사만 할 때)

«리서치해줘» · «레퍼런스 찾아와» · «이 스타일 조사» · «조사해서 정리해줘» 는 `vibe-research` 가 맡는다.
worktree · 브랜치 · `bootstrap.cjs` · Spec Kit 없이, 지금 작업 폴더에서 문서 한 장으로 끝난다.

1. `docs/research/INDEX.md` 부터 — 이미 조사한 것이 있는지 (`YYYY-MM-DD-slug.md: 한 줄`). 비슷한 문서가 있으면 쓰기 전에 «고칠까 / 새로 쓸까» 를 묻는다.
2. 조사 — 공식 문서 · 원본 코드 · 실측 로그에 출처를 붙여서. 다음 기능이 그대로 참조할 값(디자인 토큰 · 폰트 스펙 · 프리셋 · 셰이더 파라미터)은 `## 추출 규격` 표로 따로 모은다.
3. `docs/research/YYYY-MM-DD-<slug>.md` — 맨 위 네 줄: 결론 / 연결 위치 · 키워드 / 선택한 방식 · 추출 규격 / 버린 대안 · 주의점.
4. `docs/research/INDEX.md` 에 한 줄 추가 (없으면 `# 리서치 목차`).
5. 커밋 · 푸시는 말할 때만 — 끝에 한 줄로만 묻는다.

남긴 문서는 `vibe-feature` 가 0-0 에서 찾아 judge 에 경로로 넘긴다 — spec · plan 이 그 문서의 결론 · 규격을 그대로 쓰고, 같은 조사를 다시 하지 않는다. `docs/research/` 가 없는 프로젝트는 첫 리서치 때 생긴다.

## 중복·접점과 INDEX

기존 코드가 쌓인 프로젝트에 얹으면 제일 비싼 실수가 같은 화면을 두 번 만드는 것이다. 그래서 `vibe-feature` 는 **worktree · 브랜치를 만들기 전(0-0)** 에 확인한다.

1. `specs/INDEX.md` — `NNN-slug: 한 줄 요약` 한 줄/기능 목차. 먼저 이것만 읽는다 (20개여도 20줄).
2. `docs/research/INDEX.md` — 이미 조사해 둔 것 목차 (`YYYY-MM-DD-slug.md: 한 줄`). 인덱스 한 줄이 이번 요청과 닿으면 그 문서 하나만 열어 judge 에 경로로 넘긴다 — 조사가 spec · plan 으로 바로 이어지고, 에이전트가 같은 것을 다시 찾지 않는다.
3. 인덱스가 없거나 «설치 전부터 있던 코드» 를 못 지우면 — 일회용 `Explore` 서브에이전트 1회(읽기 전용). 돌려받는 것은 `중복 여부 · 관련 파일 경로 · 2줄 요약` 뿐, 코드 원문은 본진 컨텍스트에 들어오지 않는다.
4. 겹치면 새 번호를 잡기 전에 «이미 있는 NNN-slug 를 고칠까 / 새로 만들까» 를 묻는다.

인덱스는 `6 보고` 에서 judge 가 한 줄을 만들고 `7 ship` 에서 runner 가 갱신한다 — 손으로 관리하지 않아도 최신으로 남는다.

## 단계 묶음

맥락이 이어지는 앞단은 한 에이전트 호출로 묶는다 — `1 specify + 2 clarify`, `3 plan → 관문 → 3-T tasks + 4 analyze` (`gates.plan` 을 끄면 `plan + tasks + analyze` 한 번).
경계는 사람이 판단하는 곳(관문 · 질문)이고, **생성(`vibe-builder`)과 검증(`vibe-judge`)은 묶지 않는다**.
구현은 반대로 **tasks 의 phase 마다 새 builder** 로 끊는다. 한 builder 가 전체를 들고 있으면 길어진 맥락을 매번 다시 읽는다.

## 워커 (Herdr, 선택)

Codex의 `vibe-setup`은 Unity가 감지되면 기능별 워커를 켤지 묻고, 새 프로젝트에는 켜기를 추천한다. 다시 설정할 때는 저장된 선택이 먼저 나온다. 설정 파일에서 직접 끄려면 `vibe.config.local.json`의 `workers.enabled`를 `false`로 설정한다. 이후 설정을 다시 실행해도 이 값은 유지된다. `workers.enabled`를 저장하지 않은 프로젝트는 워커가 꺼진 상태로 동작한다. Claude Code의 `/vibe-setup`은 Herdr 명령(`hc`)이 있으면 워커를, 없으면 새 세션을 추천한다. Claude Code의 `/vibe-setup` 또는 Codex의 `$vibe-sdd-proof:vibe-setup`에서 켤 수 있다. Codex 워커는 현재 터미널에서 접속 가능한 Herdr 코어(`hc ls --json`)가 필요하다. 기본 `worktree` 모드는 원본 Git 저장소와 유효한 기준 커밋, `worktree.enabled: true`가 필요하다.

워커는 쓰는 사람만 켠다. 프로젝트 루트에 개인 설정 `vibe.config.local.json`을 만들고 `workers`를 적는다. `/vibe-setup`도 이 파일에 저장한다.

```json
{
  "workers": { "enabled": true }
}
```

`worktree` 모드는 기능별 Git worktree에 같은 호스트의 워커를 열고 질문과 승인 요청을 전달한다. Codex에서 `"workers": { "enabled": true, "mode": "shared-unity" }`를 설정하면 현재 Unity 프로젝트에서 기능별 워커를 연다. Git 초기화 없이 쓰며, 읽기 전용 작업은 병행하고 파일 수정과 Unity 조작은 한 워커씩 진행한다. Claude Code 워커 모델은 `workers.model`(기본 `sonnet`), Codex 워커 모델은 `workers.codexModel`(생략하면 Codex CLI 기본값)로 지정한다. 역할별 모델은 `models`에서 설정한다. [워커 실행과 메시지 양식](skills/vibe-feature/workers.md)

### Herdr가 없을 때: 기능마다 새 세션

`"workers": { "enabled": true, "mode": "session" }`이면 vibe가 중복 확인을 마친 뒤 새 세션으로 넘긴다. Claude 데스크톱에서는 worktree를 켠 새 세션을 직접 연다. ChatGPT 데스크톱의 Codex에서는 한 번 묻고 새 채팅을 연다. 여는 도구가 없는 앱이나 터미널에서는 붙여 넣을 인계 글을 주고 사용자가 연다. 앱의 Worktree를 켜고 열었다면 `bootstrap.cjs launch --here`가 그 폴더를 그대로 쓴다. 이미 새로 연 대화에서 요청하면 넘기지 않고 바로 진행한다. [인계 방법](skills/vibe-feature/session.md)

## 개인 설정

`vibe.config.local.json`은 공유 `vibe.config.json` 위에 덮어 읽는 파일이다. git에 올리지 않으며, `.gitignore`에 직접 넣거나 `/vibe-setup`에 맡긴다. 파일이 없으면 공유 설정만 쓴다.

- 적을 수 있는 칸은 `workers`와 `models`뿐이다. 검사, 증명, 관문, 경로까지 사람마다 다르면 같은 코드의 판정이 달라지므로 다른 칸은 오류로 막는다.
- `models.host`가 공유 설정과 다르면 공유 쪽 역할별 모델은 쓰지 않는다. 호스트마다 모델 이름이 다르기 때문이다.
- 새 worktree에는 이 파일이 복사되지 않는다. worktree에 파일이 없으면 원본 저장소의 같은 위치에서 읽는다.
- 0.9부터 읽는다. 플러그인을 업데이트해도 프로젝트에 설치된 확장은 그대로이므로 `vibe-setup`을 다시 돌려 확장을 올린다. 옛 확장은 이 파일을 오류 없이 무시한다.
- `node .specify/extensions/vibe/tools/workers.cjs`가 합쳐진 워커 설정과 읽은 개인 파일을 보여 준다.

## 교정을 규칙으로

사람이 한 번 바로잡은 실수(관문에서 수정 · 의미 검토 어긋남 · 같은 실패 2회 · «틀렸어»)가 나오면 vibe-feature 가 한 문장만 묻는다:
«다음부터 자동으로 막게 할까?» — 응이면 pstack `correct` 가 있으면 그것으로, 없으면 간이 절차로
구조 › 검사기 › 테스트 › 규칙 문장 순으로 막는 곳을 만들고, 방금 실수에서 실패하는지 보인 뒤,
`CLAUDE.md` 의 `## 규칙 ↔ 막는 곳` 표에 한 줄을 더한다.

### 규칙 ↔ 막는 곳

| 규칙 | 막는 곳 |
|---|---|
| 화면 SC(보인다·화면·표시…)는 screen 증명 필수. test 만이면 FAIL. 예외 [화면 아님: 이유] | judge-sc-evidence.cjs · self-test «화면 SC 를 test 로만» |
| 채널 설정이 없어도 화면 증명이 브라우저를 찾는다 | 구조 — evidence-report.cjs `loadChromium().launch()` 가 내장 → chrome → msedge 로 스스로 바꿈 (채널 없이 002 재현: 전 FAIL · 후 PASS) |
| 설치 직후 세션에서 hook 명령이 «Unknown skill» 이어도 멈추지 않는다 | 판단 — 호스트가 스킬을 다시 읽는 시점은 막을 수 없음. 에이전트 규칙(SKILL.md 직접 읽기) · setup 끝 «새 대화» 안내 · doctor 점검 |
| 기능 문서(plan · tasks · quickstart)와 drive · 레시피에 절대경로를 쓰지 않는다 (커밋되면 내 PC 사용자 이름까지 공개됨) — vibe 도구는 `.specify/extensions/vibe/…` | check-paths.cjs · hook after_plan · after_tasks(scaffold) · self-test «문서에 절대경로» (002 재현: 전 5건 FAIL · 후 OK) |
| vibe 확장은 main 에서만 설치 · 업데이트. 기능 브랜치가 확장 파일을 바꾸면 출시 전에 막는다 | ship-check.cjs · vibe-setup «main 에서만» · self-test «브랜치에서 확장 파일 바꿈» (002 재현: 확장 26개 · 충돌 14개 FAIL → main 맞춤 후 OK, PR MERGEABLE) |
| PR 을 만들기 전에 base 와의 충돌을 먼저 찾는다 | ship-check.cjs (git merge-tree) · self-test «main 과 충돌» |
| PR 본문은 증명 · SC · 사람이 확인한 것을 고정 형식으로 | 판단 — vibe-feature `ship.md` 의 형식 |
| 리서치 직후 바로 만들 때 문서가 사라지지 않는다 — 끝에 커밋 · 푸시를 묻고, 안 올린 리서치는 bootstrap 이 새 worktree 로 옮긴다 | vibe-research «5. 원격에 올리기» · bootstrap.cjs carryResearch (재현: 푸시함 → 안 옮김 · 커밋 안 함/푸시 안 함 → 옮김) |
| 린트 · 전체 테스트는 개발자가 관리하는 명령을 가리키기만 하고, 이번 변경이 새로 깨뜨린 것만 막는다 | run-checks.cjs (checks · base 비교 캐시) · run-proof 가 증명 전에 실행 · 보고서 · PR 댓글에 한 줄 (재현: 새 실패 ❌ exit 1 · base 에서도 실패 ⚠ 통과) |
| 검사를 끄거나 약하게 만드는 변경은 개발자 확인 없이 출시하지 않는다 | ship-check.cjs «검사 약화» (설정 파일 · eslint-disable · @ts-ignore · noqa · .skip · .only) · `--allow-check-changes` · PR «개발자 리뷰 필요» 절 |
| 최종 기준은 CI | ci-status.cjs (gh pr checks 대기 · 요약) — CI 없으면 그렇다고 알림 |
| 교정 질문은 처음 듣는 사람이 고를 수 있게 «무슨 일 · 그냥 두면 · 막으면 · 대가» 를 먼저 쓴다 | 판단 — 대화 문장은 검사기로 못 막음. vibe-feature 교정 절의 고정 형식 |
| 새 기능은 worktree · 브랜치를 만들기 전에 `specs/INDEX.md` · `docs/research/INDEX.md` · 기존 코드부터 본다 (겹치면 «기존 기능을 고칠까» 먼저) | 판단 + 1회 Explore — vibe-feature «0-0 사전 확인» · vibe-judge 는 0-0 결과 없이 시작하지 않음 |
| 맥락이 이어지는 앞단(specify+clarify · tasks+analyze)은 한 judge 호출로 묶고, 생성(builder)과 검증(judge)은 나눈다 | 판단 — vibe-feature «단계 묶음» · agents/vibe-judge |

## 사람이 판단하는 곳

Spec Kit 이 사람에게 맡긴 지점에서만 멈춘다. 나머지는 묻지 않고 진행.

| 지점 | 무엇을 |
|---|---|
| 0-0 중복·접점 | 겹치는 기능·기존 접점이 있으면 «기존 기능을 고칠까 / 새로 만들까» — worktree 를 만들기 전 |
| specify | `[NEEDS CLARIFICATION]` 질문 (최대 3) |
| clarify | 모호성 질문 (최대 5, 하나씩) |
| **spec 관문** | SC · 요구사항 · 에이전트가 정한 가정을 보고 승인 — **필수** |
| **plan 관문** | 파일 · 기술 선택 · SC 증명 수단을 보고 승인 — `gates.plan` (기본 켬) |
| analyze | 찾은 문제를 고칠지 |
| implement 전 | 체크리스트 미완 항목이 있으면 진행할지 |
| 보고서 | SC 표의 근거가 문장을 재는지 |

사용자에게 보이는 동작(문구 · 입력 처리 · 기준값)을 에이전트가 가정으로 정하지 않는다 — 질문으로 올린다.

## 역할별 모델

`vibe-feature` 는 오케스트레이터만 하고, 단계는 역할 에이전트에 맡긴다.

| 역할 | 에이전트 | 단계 | medium(기본) |
|---|---|---|---|
| judgment | `vibe-judge` | specify+clarify · plan · tasks+analyze · 의미 검토 | opus |
| build | `vibe-builder` | implement · 테스트 · drive 채우기 | sonnet |
| run | `vibe-runner` | bootstrap · scaffold · 테스트/증거 실행 · PR | haiku |

**Claude Code** — 예산 `large`(opus/opus/sonnet) · `medium`(opus/sonnet/haiku) · `small`(sonnet/haiku/haiku).
역할별 덮어쓰기는 `models.judgment|build|run` 에 `opus|sonnet|haiku|fable|inherit`.

**Cursor** — `/vibe-setup` 이 그 세션에서 쓸 수 있는 모델 slug 를 감지해 `models.available` 에 적고,
예산에 맞춰 역할마다 고른다 (GPT · Gemini · Composer · Claude 등 섞어도 됨). 감지 안 된 slug 는 쓰지 않는다. `inherit` · `auto` 허용.

```json
"models": {
  "host": "cursor",
  "budget": "medium",
  "available": ["<감지된 slug>", "..."],
  "judgment": "<가장 강한 추론 모델>",
  "build": "<코드용 중간 모델>",
  "run": "<싸고 빠른 모델>"
}
```

현재값: `node .specify/extensions/vibe/tools/models.cjs --table`.

## 구성

| 경로 | 내용 |
|---|---|
| `.claude-plugin/` · `.cursor-plugin/` | 플러그인 · 마켓플레이스 매니페스트 |
| `hooks/` | Claude Code 자동 트리거 — `UserPromptSubmit` 이 말로 하는 기능 요청에 `vibe-feature` 안내를 덧붙인다 (vibe 프로젝트에서만). `hooks/user-prompt-submit.test.cjs` 는 `extension/scripts/self-test.cjs` 가 같이 돌린다 |
| `skills/vibe-setup/` | 온보딩 |
| `skills/vibe-doctor/` | 환경 점검 |
| `skills/vibe-research/` | 조사 → `docs/research/` 문서 한 장 · 목차 (`INDEX.md`) |
| `skills/vibe-feature/` | 기능 루프 오케스트레이터 |
| `agents/` | 역할 에이전트 — vibe-judge · vibe-builder · vibe-runner |
| `extension/` | **Spec Kit 확장 `vibe`** — `extension.yml` · `commands/` (hook 명령 3개) · 아래 도구 |
| `extension/tools/models.cjs` | 역할 → 모델 해석 |
| `extension/tools/parse-spec-sc.cjs` | spec.md 에서 `**SC-###**` 와 `[N/A: 이유]` · `[화면 아님: 이유]` 읽기 |
| `extension/tools/drive-scaffold.cjs` | SC 마다 TODO check 가 든 drive · 레시피 뼈대 |
| `extension/tools/evidence-report.cjs` | drive 가 쓰는 캡처 · check · `result.json` · `index.html` |
| `extension/tools/judge-sc-evidence.cjs` | spec ↔ 결과 대조 판정 |
| `extension/tools/resolve-auto-proof.cjs` | spec 번호로 drive 찾기 |
| `extension/tools/check-paths.cjs` | 기능 문서 · drive · 레시피의 절대경로 찾기 |
| `extension/tools/ship-check.cjs` | 출시 전: 기능 브랜치가 확장 파일을 바꿨는지 · base 와 충돌 나는지 |
| `extension/tools/publish-report.cjs` | 증명 보고서를 PR 댓글로 (캡처는 `vibe-proof` 브랜치) |
| `extension/tools/terms.cjs` | spec 의 새 말을 용어집과 대조 · 확정된 말을 용어집에 더하기 |
| `extension/lib/seal.cjs` | 봉인 허용 경로 · 비교 (publish-report 와 verify-seal 이 함께 씀) |
| `extension/scripts/detect.cjs` | 프로젝트를 읽어 설정 값 추정 (setup «모르겠어요») |
| `install/check.ps1` · `install/check.sh` | 준비물 확인 (· Windows `-Install`) |
| `templates/starter/` | 빈 저장소용 앱 뼈대 |
| `extension/tools/run-checks.cjs` | 공통 검사 실행 · base 비교 (새 실패만 막음) |
| `extension/tools/ci-status.cjs` | PR 의 CI 결과 기다려 요약 |
| `extension/tools/run-proof.cjs` | 서버 재시작 · 준비 명령 · drive · 판정 한 번에 |
| `extension/scripts/bootstrap.cjs` | 기능별 worktree · DB · 포트 · 서버 (next · launch · restart · status · doctor · cleanup) |
| `extension/scripts/self-test.cjs` | 판정기 셀프 테스트 (브라우저 없이) |
| `extension/lib/config.cjs` | `vibe.config.json` 로더. `vibe.config.local.json`을 덮어 읽는다 |
| `extension/tools/workers.cjs` | 개인 설정까지 합친 워커 설정 출력 |
| `templates/` | `vibe.config.json` 기본값 · 라우팅 규칙 · `pull_request_template.md`(PR 기본 형식) |

`/vibe-setup` 이 확장을 프로젝트의 `.specify/extensions/vibe/` 로 설치한다. 이후 도구는 거기서 부른다. 사용자 레포에는 그 확장 · `vibe.config.json` · 기능별 drive · 레시피가 남는다.

## 판정 규칙

| 실패 | 조건 |
|---|---|
| 증명 없음 | spec 의 SC 중 check 가 없는 것 |
| 엉뚱한 SC | spec 에 없는 SC id |
| 수단 이상 | via 가 `screen` · `test` · `na` 가 아님 |
| 구현 중 N/A | spec 에 `[N/A: …]` 가 없는데 na |
| 캡처 없음 | screen 인데 `shots[]` PNG 가 결과 폴더에 없음 |
| 테스트 못 찾음 · 실패 | Vitest·pytest JSON 또는 Unity NUnit XML에 해당 SC 테스트가 없거나 통과하지 않음 |
| 미완 | TODO 가 남았거나 ok:false |
| 화면 SC 를 test 로만 | 화면 SC 인데 screen check 0개 (`[화면 아님: 이유]` 없음) |

테스트 리포트 경로는 `testReports` 설정 (`{runId}` 치환 가능) 또는 check 의 `testReport`.

## 판정이 못 하는 것

근거가 SC 문장의 *뜻*을 재는지는 사람이 본다. 보고서의 SC 표를 줄마다 확인.

## License

MIT
