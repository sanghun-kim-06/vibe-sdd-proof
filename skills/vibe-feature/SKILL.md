---
name: vibe-feature
description: 구어체 기능 요청을 받아 명령어 없이 끝까지 — 중복·접점 확인(기능 목차 + 리서치 목차) → 전용 worktree · 포트 → Spec Kit (specify → clarify → plan → tasks → analyze → implement, 맥락이 이어지는 앞단은 묶어서) → SC별 증명 보고서 → «됐다» 면 PR. 사람은 쉬운 질문과 확인에만 답한다. 지적을 받으면 다시 안 생기게 구조로 막을지 묻는다. "만들어줘", "이런 기능 가능?", "기능 추가", "바이브" 에 쓴다. 조사만 필요하면 vibe-research.
---

# vibe-feature — 입구

사용자는 명령어를 모른다. 너는 Spec Kit 단계를 알아서 고르고, 사람이 판단할 곳에서만 **쉬운 말로** 묻는다.
Spec Kit 명령 이름(`/speckit-…`)을 사용자에게 시키지 않는다.

- `X` = `.specify/extensions/vibe` — 프로젝트에 설치된 vibe 확장(증명 도구). 없으면 아래 설정 안내를 따른다.
- `R` = `docs/research` — `vibe-research` 가 남긴 조사 문서 목차(`R/INDEX.md`)와 문서. 0-0 에서만 읽는다.
- `P` = 이 배포본의 루트. Codex에서는 이 스킬의 실제 경로에서 `skills/vibe-feature/SKILL.md` 를 뺀 경로, 플러그인 호스트에서는 해당 플러그인 루트 — 예시 · 질문 같은 온보딩 문서를 읽을 때만 쓴다 (에이전트 · 문서에 넘기지 않는다).
- `vibe.config.json` 이 없어도 설정을 안내하고 멈춘다. Codex는 `$vibe-sdd-proof:vibe-setup`, 플러그인 호스트는 `/vibe-setup`을 사용한다.
- 에이전트에게 넘기는 명령 · 문서에 적게 하는 명령은 **프로젝트 기준 경로만** — vibe 도구는 `X/…`, 판정은 `/speckit.vibe.proof`. 플러그인 설치 경로 · 내 PC 절대경로를 넘기지 않는다 (plan · tasks 뒤 hook 이 잡는다).
- 증명(SC 형식 확인 · drive 뼈대 · 판정 · 보고서)은 **Spec Kit hook 이 자동으로** 한다: specify/clarify 뒤 `speckit.vibe.check-spec`, tasks 뒤 `speckit.vibe.scaffold`, implement 뒤 `speckit.vibe.proof`. 너는 hook 결과를 읽기만 한다.

## 진행 규칙

- 관문이 아닌 단계는 묻지 않는다. 끝날 때 한 줄: `[vibe NNN] <단계> 완료 (<모델>) → <파일>`
- 멈추는 때 (Spec Kit 이 사람에게 맡긴 지점):
  0. 0-0 에서 겹치는 기능 · 기존 접점을 찾았을 때 (기존 고치기 / 새로 만들기)
  1. specify 의 `[NEEDS CLARIFICATION]` (최대 3)
  2. clarify 질문 (최대 5)
  3. **spec 관문 — 필수, 끌 수 없음**
  4. **plan 관문 — `gates.plan` (기본 켬)**
  5. analyze 가 고칠 것을 내면 고칠지
  6. implement 전 체크리스트 미완이면 진행할지
  7. 프로젝트 규칙상 사람 판단 · 같은 실패 2회
  8. **교정 순간** — 아래 «교정을 규칙으로»
- 질문은 현재 호스트의 질문 도구로 선택지와 추천을 보낸다. 도구가 없으면 채팅으로 묻고 답을 기다린다. 전문 용어 대신 사용자가 화면에서 보게 될 말로.
- 헌법(프로젝트 원칙)이 비어 있으면 기능 하나에 **한 번만** 묻는다 (아래 «헌법»). 거절 · 침묵이면 이번 기능은 그대로 진행하고 다시 묻지 않는다.
- 관문은 명시적 승인으로만 통과. 침묵 · 다른 이야기 · 에이전트 요약은 승인이 아니다.
- **맥락이 이어지는 단계는 한 judge 호출로 묶는다** (아래 «단계 묶음»). 관문 · 생성/검증 경계는 넘지 않는다.
- 커밋 · 푸시 · PR · 머지는 사용자가 말할 때만.

## 0-0 사전 확인 (중복·접점)

새 기능 번호를 잡기 전에 «이미 있는가» 부터 본다. 기존 코드가 쌓인 프로젝트에 얹으면 제일 비싼 실수가 같은 화면을 두 번 만드는 것이고, `0 준비`(`bootstrap.cjs launch`) 뒤에는 worktree · 브랜치 · DB · 포트가 이미 생겨 되돌리기가 번거롭다. 그래서 **`0 준비` 앞에서** 확인한다.

1. **`specs/INDEX.md` 를 먼저 읽는다** (있으면). `NNN-slug: 한 줄 요약` 한 줄/기능이라 20개여도 20줄 — 컨텍스트를 거의 먹지 않는다.
   - **`docs/research/INDEX.md` 도 같이 읽는다** (있으면). `YYYY-MM-DD-slug.md: 한 줄` 한 줄/리서치라 역시 거의 먹지 않는다. 인덱스 한 줄이 이번 요청과 닿을 때만 그 문서 하나를 열어 읽는다 (전부 읽지 않는다).
2. 인덱스가 없거나, 인덱스만으로 «설치 전부터 있던 코드» · 이번 요청과 겹치는 곳을 지울 수 없으면 **일회용 `Explore` 서브에이전트 1회** (읽기 전용, 프로젝트 루트). Codex에서는 읽기 전용 탐색 역할을 쓰고, 위임이 불가능하면 같은 범위를 직접 읽는다. 빈 프로젝트(`specs/` 도 소스도 없음)면 띄우지 않고 결과를 `새 기능` 으로 두고 바로 0 준비로.
   - 시킬 것: `specs/` 와 소스에서 이번 요청과 같은 일을 하는 기능 · 이번 요청이 붙을 자리를 찾아라.
   - 돌려받을 것: **`중복 여부 · 관련 파일 경로 · 2줄 요약` 만**. 코드 원문 · 검색 로그는 받지 않는다 (본진 컨텍스트에 남기지 않는다). 코드가 필요하면 받은 경로로 직접 읽는다.
3. 겹치는 기능 · 접점이 있으면 **아무것도 만들기 전에** 묻는다.
   - 요청이 아래 «작은 수정» 조건에 맞으면 첫 선택지: «`NNN-slug` 를 작은 수정으로 바로 (추천) — 확인 한 번 뒤 고치고 증명 · PR» → «작은 수정» 절로.
   - «이미 있는 `NNN-slug` 를 고칠까» → 그 기능의 worktree · 브랜치에서 spec 을 고치는 흐름 (전체 단계). 새 번호 · 새 worktree 를 만들지 않는다.
   - «새 기능으로 만들까» → 아래 0 준비로.
4. 겹침이 없으면 한 줄 남기고 넘어간다: `[vibe] 중복 없음 — INDEX n줄 · 리서치 r줄 · 기존 접점 m곳` (인덱스가 없었으면 `INDEX 없음 → Explore 1회`).
5. 확인 결과(`새 기능` 또는 `기존 NNN 확장`)를 judge 에게 넘기는 것에 한 줄로 붙인다 — judge 는 이 줄이 없으면 시작하지 않는다.
   - 이번 요청에 닿는 리서치 문서가 있으면 그 경로(`docs/research/YYYY-MM-DD-<slug>.md`)도 함께 넘긴다 — judge 가 `1 specify + 2 clarify` · `3 plan` 에서 그 문서의 결론 · 추출 규격을 그대로 참고하고, 같은 것을 다시 조사하지 않는다. 문서가 여럿이면 2개까지.
   - 닿는 문서가 없고 조사가 먼저 필요하면 `vibe-research` 로 넘긴다고 한 줄 알린다 (기능 흐름을 멈추지 않고 조사만 먼저 — 결과 문서 경로를 받아 1 specify 로).

## 작은 수정 (tweak)

«버튼 문구만 바꿔줘» 에 specify 부터 관문 두 번을 다 돌면 아무도 안 쓴다. 이미 있는 기능을 **조금** 고치는 요청은 짧은 길로 간다.

**조건 (전부 맞아야)** — 0-0 에서 네가 판단한다. 애매하면 전체 길.
- 이미 있는 기능 `NNN` 하나 안에서 끝난다 (INDEX · spec 으로 확인)
- 바뀌는 것이 문구 · 값 · 제한 · 배치 · 스타일, 또는 SC 를 1개 더하는 정도
- 새 화면 · 새 경로 · 새 저장 데이터 · 새 외부 의존이 없다
- 고칠 파일이 대략 3개 이하

**순서**

| 순서 | 역할 | 할 일 |
|---|---|---|
| T0 | run | 기능 NNN 이 **base 에 이미 머지됐으면** `bootstrap.cjs launch --number NNN --slug <짧은 이름> --tweak` → 브랜치 `fix/NNN-<짧은 이름>` · 새 worktree. **아직 PR 이 열려 있으면** 새 브랜치를 만들지 않고 그 기능의 worktree · 브랜치에서 고친다 (같은 PR 에 커밋이 더해진다) |
| T1 | judgment | 한 호출: spec 의 바뀌는 SC 를 고치고(또는 1개 더함) `## Clarifications` 에 `- YYYY-MM-DD 작은 수정: <무엇을 왜>` 한 줄 · plan 의 «SC 증명 수단» 표의 해당 행 · tasks 끝에 `## 수정 YYYY-MM-DD` phase (구현 task + drive 의 해당 SC check 고치기). hook(check-spec · check-paths)은 그대로. **조건을 벗어나면**(새 화면 · 데이터가 필요) 고치지 말고 `questions` 로 «전체 길로 바꿀까» |
| T1-G | 너 | 수정 관문 (아래 출력). 승인 전엔 고치지 않는다 |
| T2 | build | Spec Kit implement 로 `수정` phase 만. 끝에 hook 이 증명 — 바뀐 SC 뿐 아니라 **그 기능의 SC 전부**가 다시 PASS 여야 한다 (다른 곳이 깨지지 않았는지) |
| T3 | judgment | 바뀐 SC 만 의미 검토 |
| T4 | run → 너 | «됐다» → «출시» 그대로 (PR 제목 `fix(NNN): <한 줄>`) |

수정 관문:

```text
[vibe NNN] 작은 수정 — 확인해 줘
바뀌는 것: SC-00x  전 «…»  →  후 «…»   (전부)
새로 생기는 것: SC-00y «…»  (있으면)
고칠 곳: 파일 n개 · 증명 다시 돌릴 SC 전부(n개)
좋으면 «승인».
```

중간에 조건을 벗어나면 (예: 구현하다 보니 새 저장 데이터가 필요) 멈추고 묻는다 — «전체 길로 바꿀까 (추천) / 범위를 줄일까». 전체 길이면 같은 브랜치에서 plan 부터.

## 단계 묶음

Spec Kit 단계를 하나씩 새 에이전트로 끊으면 같은 맥락(spec → plan → tasks)을 매번 다시 읽는다. **맥락이 이어지는 앞단만** 한 번의 judge 호출로 묶는다.

| 묶음 | 한 번의 judge 호출 | 그 안에서 멈추는 곳 |
|---|---|---|
| 1–2 | `1 specify` → `2 clarify` | `[NEEDS CLARIFICATION]` · clarify 질문 — `questions` 로 돌려주면 네가 묻고, 답을 붙여 같은 역할에 다시 |
| 3 (`gates.plan` 켬, 기본) | `3 plan` | **plan 관문** — 승인 뒤 따로 `3-T tasks` + `4 analyze` 한 호출 |
| 3-T–4 | `3-T tasks` → `4 analyze` | analyze 가 고칠 것을 내면 고칠지 |
| 3–4 (`gates.plan` 끔) | `3 plan` → `3-T tasks` → `4 analyze` | analyze 가 고칠 것을 내면 고칠지 |

- 경계는 **사람이 판단하는 곳**(관문 · 질문)이다. 관문을 넘어 다음 묶음까지 한 호출로 가지 않는다 — 관문은 명시적 승인으로만 통과.
- **생성과 검증은 묶지 않는다**: `5 implement` 는 `vibe-builder`, `6 보고` 의 SC 표 의미 검토는 `vibe-judge`. 한 호출에 넣지 않는다.
- 묶음 호출에서도 **명령마다 hook 절차를 그대로** 따른다 — `speckit.vibe.check-spec`(specify · clarify) · `speckit.vibe.check-paths`(plan) · `speckit.vibe.scaffold`(tasks). hook 을 건너뛰고 다음 명령으로 넘어가지 않는다.
- 묶음 중간에 멈췄다가 다시 부를 때는 **이미 된 단계를 다시 하지 않는다** — 파일 상태를 보고 이어서 (spec 을 다시 쓰지 않는다).
- 넘길 때 맡은 묶음을 단계 이름으로 적는다 (`specify+clarify` · `plan` · `tasks+analyze`) + «묶음 밖으로 나가지 말 것».

## 관문 출력

spec 관문 (clarify 뒤):

```text
[vibe NNN] 이렇게 만들게 — 확인해 줘
되는 것 (SC): 번호 · 문장 (전부)
요구사항: FR 번호 · 한 줄 (전부)
내가 정한 것: Assumptions 전부 — 화면 동작에 영향 있으면 ⚠
아직 모르는 것: 남은 [NEEDS CLARIFICATION]
새로 생긴 말 (용어집에 없는 것이 있을 때만):
  말 | 쉬운 풀이 제안
좋으면 «승인», 고칠 곳은 그냥 말해 줘.
```

### 새로 생긴 말 확인

배경: AI 가 지은 어색한 말(«허용 분», «지난 분»)이 spec → 화면 → PR 로 그대로 퍼진 적이 있다. 말은 spec 에서 처음 생길 때 사람이 고른다.

1. judge 는 `specify+clarify` 를 마친 뒤 `node X/tools/terms.cjs check --specs <NNN-dir>` 를 돌린다. spec 의 «» 로 묶인 말 중 용어집(`vibe.config.json` 의 `glossary`, 기본 `docs/glossary.md`)에 없는 후보가 나온다. 용어집 파일이 없으면 «건너뜀» 이고 이 절 전체를 건너뛴다.
2. 후보 중 **화면에 그대로 찍히는 문구**(«저장됨» 같은 글자 그대로)는 뺀다. **spec 에서 처음 정의된 상태 · 동작 이름**만 남겨 `newTerms: 말 | 쉬운 풀이 제안` 으로 돌려준다 (풀이는 용어집 문체, 화면에서 일어나는 일로 한 줄). 없으면 `newTerms: 없음`.
3. 너는 spec 관문 출력에 «새로 생긴 말» 줄로 그대로 보인다. 말이 어색해 보이면(안 쓰던 단위 · 내부 말투) 대안을 한 가지 곁들여 묻는다. 사용자가 고르거나 바꾼 말이 확정이다. 용어집에 «현장 말» 칸은 만들지 않는다.
4. 사용자가 바꾼 말이 있으면 judge 에 spec 의 그 말을 고치게 한다 (spec 전체에서 한 번에). 관문을 다시 보이지 않고 «고쳤다» 한 줄만 알린다.
5. 승인되면 확정된 말마다 `node X/tools/terms.cjs add --term <말> --easy "<쉬운 풀이>" [--code <코드 이름>]` 로 용어집에 한 줄 더한다. 용어집은 이 기능 PR 에 같이 실린다.

plan 관문:

```text
[vibe NNN] 이렇게 만들 거야
만들/바꿀 파일 · 기술 선택 · 외부 의존 추가 여부
SC 를 어떻게 증명할지: SC / 화면 캡처 · 테스트 · 면제 / 어떻게
  ⚠ «화면에 보인다» SC 인데 테스트로 잡힌 것
위험 · 되돌리기 어려운 것
좋으면 «승인».
```

수정 요청 → judge 에 넘겨 고치고 같은 관문을 다시. 수정 요청은 «교정 순간» 이기도 하다.

## 역할별 모델

너(메인 채팅)는 오케스트레이터다. 단계는 역할 에이전트에 맡기고 요약만 보고 다음을 정한다.
시작할 때 한 번: `node X/tools/models.cjs` → `{"host","judgment","build","run"}`.

| 역할 | 에이전트 | 맡는 것 |
|---|---|---|
| judgment | `vibe-judge` | specify+clarify · plan · tasks+analyze · 의미 검토 · 교정 설계 |
| build | `vibe-builder` | implement (drive TODO 포함) · 교정 검사 만들기 |
| run | `vibe-runner` | bootstrap · 증명 다시 돌리기 · PR |

- Claude Code: Agent 도구, `subagent_type` = 에이전트, `model` = 역할 값. Cursor: Task 도구, `model` = slug. `inherit` 이면 `model` 생략. 모델 호출 실패 시 한 번만 `inherit` 으로 다시, 최종 출력에 적음.
- Codex: 사용할 수 있는 위임 도구로 역할 하나씩 실행한다. 각 호출에 `P/agents/vibe-judge.md`, `vibe-builder.md`, `vibe-runner.md` 중 해당 역할의 본문을 실어 보낸다. 모델을 상속할 때는 모델 인자를 생략한다. 호스트가 위임이나 모델 지정을 지원하지 않으면, 가능한 경우 모델을 상속하고 위임할 수 없는 단계는 직접 수행한다. 구현과 검증은 별도 단계로 진행하고 검증에서 증명 파일과 판정 도구의 결과를 다시 읽는다.
- Codex는 작업 대상 worktree에서 `.agents/skills/speckit-<단계>/SKILL.md` 를 읽는다. hook의 `speckit.vibe.<이름>` 은 `.agents/skills/speckit-vibe-<이름>/SKILL.md` 다. 현재 세션에서 스킬 호출이 안 되면 그 파일을 읽고 실행한다. 강제 hook은 파일이나 실행 결과까지 확인한 뒤 진행한다.
- 넘길 것: worktree 절대경로 · NNN · 맡은 묶음 이름 · 0-0 확인 결과(`새 기능` | `기존 NNN 확장`) · 닿는 리서치 문서 경로(있으면) · 읽을 파일 · (specify) 사용자 원문 그대로 · 해당 호스트의 Spec Kit 스킬을 읽고 **그 안의 hook 절차까지** 그대로 따르라는 말.
- 에이전트는 사용자에게 묻지 못한다. `questions` 가 오면 네가 묻고, 답을 붙여 같은 역할에 다시.
- 판정은 hook 이 낸 `JUDGE PASS/FAIL` 로만. 에이전트 요약을 믿지 않는다.

## 단계

| 순서 | 역할 | 할 일 |
|---|---|---|
| 0-0 사전 확인 | 너 (+ Explore 1회) | 새 번호를 잡기 전에 `specs/INDEX.md` + `docs/research/INDEX.md` → 모자라면 일회용 `Explore` 1회. 겹치면 만들기 전에 «기존 기능을 고칠까 / 새로 만들까», 닿는 리서치 문서는 경로로 judge 에 넘긴다 (위 «0-0 사전 확인») |
| 0 준비 | run | `node X/scripts/bootstrap.cjs next` → NNN. `bootstrap.cjs launch --number NNN --slug <slug>` → `worktree` · `base`. 이후 작업은 worktree 에서. 원격 base 에 아직 없는 리서치(커밋 · 푸시 안 함)는 bootstrap 이 새 worktree 로 옮긴다 — 출력에 «리서치 n건 … 옮김» 이 있으면 사용자에게 한 줄: «방금 리서치는 이 기능 PR 에 같이 들어가요». judge 에 넘기는 리서치 경로는 **worktree 안** 경로로 |
| 0-G 헌법 | 너 → judgment | 헌법이 비어 있으면 한 번 묻는다. 정하자면 `vibe-setup` «2-3. 헌법» 의 예시 · 질문 그대로 채운다 (아래 «헌법») |
| 1–2 | judgment → 너 | 한 번의 호출로 Spec Kit specify → clarify. 번호 NNN · 짧은 이름 slug (브랜치는 이미 있음). Codex에서 신규 기능에는 `SPECIFY_FEATURE_DIRECTORY=<specsDir>/NNN-<slug>` 를 명시해 `.specify/feature.json` 에 같은 경로가 기록되는지 확인한다. 기존 기능은 기존 spec 폴더를 지정한다. Git 확장의 브랜치 생성 hook이 설치된 프로젝트는 기존 worktree의 현재 브랜치를 `GIT_BRANCH_NAME` 으로 넘기고 hook의 브랜치 스크립트에 `--allow-existing-branch`(PowerShell은 `-AllowExistingBranch`)를 추가한다. hook이 반환한 브랜치가 현재 브랜치와 같은지 확인한다. 기존 Claude 흐름에서 지원하는 번호 옵션은 `--number NNN --short-name <slug>` 다. hook 이 SC 형식 확인. 모호성 질문은 네가 묻고 답을 붙여 이어 간다 |
| 2-G | 너 | spec 관문 — judge 가 준 «새로 생긴 말» 도 함께 (아래 «새로 생긴 말 확인») |
| 3 plan | judgment | Spec Kit plan + «SC 증명 수단» 표. 화면 증명은 vibe drive(`ev.shot`)로만, 자체 drive · 고정 캡처 경로 금지 |
| 3-G | 너 | plan 관문 (`gates.plan`) — 끄면 3-T · 4 analyze 와 한 호출 |
| 3-T–4 | judgment → 너 | 한 번의 호출로 Spec Kit tasks → analyze. tasks hook 이 drive 뼈대와 증거 phase 를 넣는다. analyze 는 읽기만 — 고칠 것이 있으면 고칠지 묻는다. judge 가 스스로 메우지 않는다 |
| 5 implement | build | 체크리스트 미완이면 먼저 묻는다. Spec Kit implement (증거 phase 의 drive TODO 포함). 끝에 hook 이 판정 — `JUDGE FAIL` 이면 같은 builder 가 고치고 hook 판정 다시. 같은 실패 2회면 멈춤 → 교정 순간 |
| 6 보고 | judgment → 너 | judge 에 보고서 SC 표 의미 검토 + `specs/INDEX.md` 에 넣을 한 줄. 어긋남이 있으면 보여 주고 고칠지 묻는다 → 교정 순간 |
| 7 ship | run → 너 | «됐다» → `specs/INDEX.md` 갱신 → 아래 «출시» 순서. «머지해» → `gh pr merge`. 머지 뒤 `bootstrap.cjs cleanup` · worktree 정리 제안 |

## 헌법 (프로젝트 원칙)

`.specify/memory/constitution.md` 가 비어 있으면(파일 없음 · `[PROJECT_NAME]` 처럼 대문자 플레이스홀더가 남음) plan · tasks 가 기준 없이 흔들린다. 그래서 **기능 하나에 한 번만** 묻는다. 비었는지 확인은 `vibe-setup` «2-3. 헌법» 의 grep 한 줄 그대로.

묻는 문장은 이 한 줄로:

```text
[vibe NNN] 아직 프로젝트 헌법(원칙)이 비어 있어 — 지금 예시 보고 1분 만에 정할까, 이번엔 건너뛸까?
```

- **정하자** → `P/skills/vibe-setup/SKILL.md` 의 «2-3. 헌법» 그대로: 성격 예시(웹 · 앱 서비스 / 크리에이티브·전시·셰이더 / CLI·도구)를 먼저 보여 주고 4개 질문(핵심 가치 · 절대 금지선 · 기술·성능 기준 · 개정 방식)을 던진 뒤, `speckit-constitution` 절차로 채운다. 사용자에게 `/speckit-constitution` 을 치라고 하지 않는다. 끝 줄: `[vibe NNN] 헌법 ok — 원칙 n개 · v1.0.0`.
- **건너뛰기** → 헌법 파일은 건드리지 않고 바로 1 specify 로. 다음 기능에서 다시 한 번 묻는다.
- 채운 파일은 `.specify/memory/constitution.md` 하나다. 커밋은 사용자가 말할 때만 — 기능 PR 에 같이 실린다. «헌법만 먼저 main 에 넣을래» 면 프로젝트 루트에서 따로 커밋한다.

## 헌법 개정

«헌법 고치자 · 원칙 바꾸자 · 이 규칙 빼자» 는 기능 흐름과 별개로 처리한다. 0-G 를 다시 묻지 않는다.

1. 판단은 judge 에게. 폴더는 **프로젝트 루트(기본 브랜치)** — 진행 중 worktree 안에서 고치면 이번 기능 PR 에 섞인다. worktree 안이면 «헌법은 루트에서 고친다» 고 한 줄 알린다.
2. `speckit-constitution` 절차 그대로: resolve-template → 바뀌는 원칙만 반영 → 버전 증가 (원칙을 뒤집거나 없앰 MAJOR · 원칙 추가·확장 MINOR · 문구·오타 PATCH) → Ratified 는 그대로, Last Amended 는 오늘 → 맨 위 Sync Impact Report → 남은 플레이스홀더 0.
3. 영향 파일 동기화: 옛 원칙 문구를 복사해 둔 곳(`.specify/templates/*` · `CLAUDE.md`/`AGENTS.md` · README 의 원칙 표)을 찾아 같이 고친다. 템플릿은 보통 런타임에 읽으므로 없으면 넘어간다.
4. 진행 중 기능에 영향이 있으면 그 기능의 spec · plan 을 어떻게 할지 묻는다 («그대로 진행» / «plan 부터 다시»).
5. 커밋은 사용자가 말할 때만. 메시지 제안 `docs: amend constitution to vX.Y.Z (…)`. 바뀐 버전 · 원칙을 한 줄로 보고.

## 출시 (ship)

runner 에게 이 순서 그대로. 앞이 실패하면 멈추고 너에게 돌아온다.

사용자가 PR을 요청했을 때 `gh auth status`와 `git remote get-url origin`을 확인한다. 준비되지 않았으면 PR에 필요한 설정을 안내하고 원격 게시 단계에서 기다린다.

1. `specs/INDEX.md` 갱신 — 6 보고에서 judge 가 준 한 줄로 `NNN-<slug>: <한 줄 요약>`. 같은 NNN 줄이 있으면 고치고, 없으면 번호 순 자리에 넣는다. 파일이 없으면 `# 기능 목차` 한 줄 + 빈 줄 뒤에 쓴다.
2. `node X/tools/ship-check.cjs` — `SHIP FAIL` 이면 push · PR 하지 않는다.
   - «vibe 확장 파일을 바꿨다» → 확장은 main 에서만. 이 브랜치의 확장 파일을 main 쪽으로 되돌린다 (출시 검사에 나온 경로를 확인하고 base 버전으로 맞춘다. Codex 확장 스킬 경로는 `.agents/skills/speckit-vibe-*` 다).
   - «합치면 충돌» → builder 에 `git merge <base>` 와 충돌 풀기를 맡긴다. vibe 확장 파일은 base 쪽으로. 풀고 나면 증명(`/speckit.vibe.proof`)을 다시 돌린다.
   - «검사를 약하게 만들 수 있는 변경» (린트 · 타입 · 테스트 · CI 설정 변경, eslint-disable · @ts-ignore · noqa · .skip · .only 추가) → 검사 규칙은 **개발자가 관리하는 영역**이다. 사용자에게 무엇이 바뀌었는지 그대로 보여 주고 묻는다:
     - «되돌리고 다른 방법으로 (추천)» → builder 에 «검사를 끄지 말고 코드를 고쳐라» 로 다시 맡긴다.
     - «개발자 확인 받을게 — 그대로 PR» → `ship-check.cjs --allow-check-changes` 로 다시. PR 본문에 «## 검사 설정 변경 — 개발자 리뷰 필요» 절로 목록을 그대로 적고, `gh pr edit --add-label needs-dev-review` (라벨이 없으면 건너뜀).
     - 교정(correct)으로 사용자가 승인해 만든 검사 · 규칙이면 묻지 않고 두 번째 길 — 본문 절 제목은 «## 규칙 추가 (교정) — 개발자 리뷰 필요».
   - 다시 2. 같은 실패 2회면 사용자에게.
3. 커밋 (메시지는 Conventional Commits, 끝에 프로젝트의 공동 작성자 줄 규칙이 있으면 따름)
4. `git push -u origin <브랜치>`
5. `gh pr create --base <base> --head <브랜치> --title "<feat(NNN): 한 줄>" --body-file <임시 파일>` — 본문은 파일로 쓰고 넘긴다 (셸 문자열 금지).
   - **형식**: 프로젝트에 `.github/pull_request_template.md` 가 있으면 그 칸 그대로. 없으면 플러그인 `P/templates/pull_request_template.md` (기본 형식). 맨 위 `## What changed`, 다음 `## 확인해 주실 것`, 그 아래 `<details><summary>증명 · 기술 정보</summary>` 안에 `## 증명` 과 `## SC`. 기계가 읽는 `## 증명` 의 `JUDGE PASS` 줄은 details 안에 두고 제목 · 줄 모양을 바꾸지 않는다.
   - `## What changed`: 존댓말 3~6줄. 첫 줄은 사용자가 화면에서 하게 되는 일 한 문장 요약, 나머지는 현장에서 바뀌는 것. 과정(어떻게 만들었나)은 적지 않는다.
   - `## 확인해 주실 것`: 머지 전에 사람이 볼 것만 (화면 확인 · 되돌리기 어려운 것 · 다른 spec 을 고친 것 · 아래 «검사 설정 변경»). 없으면 «없습니다.»
   - `## 증명`: `JUDGE PASS, SC n건, N/A n건, 의미 검토 <문제 없음 | …>` 한 줄과 공통 검사 한 줄 (`공통 검사: ✅ lint, ✅ test` / base 에서도 실패하던 것은 따로). SC 표와 화면 캡처는 «증명 보고서» 댓글에 있다고 한 줄.
   - `## SC`: SC 마다 원문 한 줄, 바로 아래에 `쉽게: …` 긍정문 한 줄 («…하는 경우 0건» 같은 이중 부정은 풀이에서 피한다).
   - 질문 · 관문 개수 같은 과정 기록은 적지 않는다. 위 2번의 «검사 설정 변경» · «규칙 추가 (교정)» 절은 목록을 `<details>` 안(`## SC` 아래)에 두고, `확인해 주실 것` 에는 «검사 설정이 바뀌어 개발자 확인이 필요합니다.» 한 줄만 적는다.
   - 문체는 아래 «사람에게 보이는 글 문체» 를 지킨다 (PR 본문 · 완료 보고 · 증명 보고서 댓글 머리말 공통).
6. `node X/tools/publish-report.cjs --specs <NNN-dir>` — 가장 최근 증명 보고서를 PR 댓글로 (쉬운 말 요약, SC 표, 캡처). 댓글 표식 `head=` 는 **증명한 커밋**(run-proof 가 `seal.json` 에 남긴 것)이다. 증명 뒤 `specs/INDEX.md` 밖 파일이 바뀌었으면 댓글을 거부하고 «증명을 다시 돌려라» 를 알린다 — 그러면 `/speckit.vibe.proof` 부터 다시 돌리고 올린다. 코드를 고치고 커밋한 뒤에는 항상 증명을 다시 돌린다. 캡처는 같은 저장소의 `vibe-proof` 브랜치에 올라간다 (코드 브랜치 · main 과 섞이지 않음). 폰으로 PR 을 열어도 보인다. 증명을 다시 돌렸으면 다시 올린다.
7. `gh pr view --json url,mergeable` — `CONFLICTING` 이면 2 로 (그 사이 base 가 움직였다).
8. `node X/tools/ci-status.cjs` — PR 의 CI 를 기다려 요약 (최종 기준은 CI). exit 3(CI 없음)이면 «CI 없음 — 로컬 공통 검사만 통과» 로 알리고 끝. exit 1(실패)이면 실패 링크를 보고, 이번 브랜치 때문이면 builder 가 고친 뒤 증명 · 4 부터 다시. base 에서도 깨지는 실패면 고치지 않고 알린다. 기다리는 동안 다른 일을 하지 않는다 (사용자에게 «CI 기다리는 중» 한 줄).
9. 사용자에게: PR 링크 · «증명 보고서» 댓글 링크 · CI 결과 한 줄.

## 교정을 규칙으로 (correct)

사람이 한 번 고쳐 준 것은 **다음엔 구조가 막게** 한다. 사용자는 이 절차를 몰라도 된다 — 네가 순간을 알아채고 한 문장만 묻는다.

**교정 순간** (하나라도):
- 관문에서 수정 요청
- 의미 검토 어긋남을 고치기로 함
- 같은 `JUDGE FAIL` 2회
- 사용자가 «틀렸어» · «아니 그게 아니라» · «또 이러네» 류로 바로잡음

**순서**
1. 먼저 지금 것을 고친다 (평소 흐름).
2. 묻는다. 한 줄 질문만 던지지 않는다 — 처음 듣는 사람이 바로 고를 수 있게 이 네 덩어리를 **질문 바로 앞에** 쓴다 (각 1~2줄, 쉬운 말, 파일명 · 도구 이름보다 화면에서 생긴 일로):
   ```text
   무슨 일: <실제로 생긴 일 — 예: «화면에 보여야 할 문구를 화면 대신 내부 함수로만 확인했어»>
   그냥 두면: <다음에 어떤 식으로 다시 생기고 왜 문제인지>
   막으면: <무엇이 자동으로 막히는지 · 어디가 바뀌는지>
   대가: <잘못 막을 수 있는 경우 · 손이 더 가는 곳 · 예외 방법>
   ```
   질문: `다음부터 자동으로 막게 할까?` 선택지: «막자 (추천)» / «이번만». 각 선택지 설명에도 결과를 한 줄로.
3. «막자» 면:
   - pstack 의 `correct` 스킬이 있으면 그 절차로 이 한 건을 처리한다.
   - 없으면 judge 에 맡긴다 (아래 «간이 correct»).
4. 끝에 한 줄: `[vibe] 규칙 추가 — <규칙> · 막는 곳 <파일/검사>`

**간이 correct** (judge 설계 → builder 구현 → judge 확인):
1. 실수의 **종류**를 한 줄로 (이번 한 건이 아니라 같은 종류 전체).
2. 막는 자리를 위에서부터 고른다. 아래로 내려갈 때는 위가 왜 안 되는지 한 줄:
   ① 구조 — 틀린 길을 없앤다 (하나뿐인 방법 · 하나뿐인 출처)
   ② 형식 · 검사기 — 잘못 쓰면 실패하고, 오류 문구가 고칠 곳을 말한다 (lint · 스키마 · 판정기 규칙)
   ③ 테스트 — 동작이 깨지면 실패
   ④ 규칙 문장 — 판단이 필요한 것만. 아무것도 실패시키지 못한다
3. ①~③ 이면 그 검사가 **방금의 실수에서 실제로 실패하는지** 증명한다 (되돌린 상태로 한 번 돌려 실패 확인 → 원복).
4. Codex에서는 프로젝트 `AGENTS.md`, 다른 호스트에서는 `CLAUDE.md` (없으면 `AGENTS.md`)의 `## 규칙 ↔ 막는 곳` 표에 한 줄: `| <규칙> | <막는 파일·검사> |`. 표가 없으면 만든다. 같은 규칙이 이미 있는데 막는 곳이 «판단» 이면 반복이다 — 한 단계 위로 올린다.
   - 막는 곳이 lint 규칙 · 테스트 · 검사 스크립트면 **프로젝트가 이미 쓰는 자리**에 넣는다 (공통 검사 `checks` 가 가리키는 명령이 그걸 돌리게 — 예: 기존 eslint 설정에 규칙, 기존 테스트 폴더에 테스트, `verify` 스크립트에 한 줄). vibe 설정에 따로 목록을 만들지 않는다. 다음 기능부터 공통 검사가 자동으로 그 규칙을 돌린다.
   - 이건 검사 설정 변경이라 출시 때 «규칙 추가 (교정) — 개발자 리뷰 필요» 로 PR 에 표시된다 (위 «출시» 2).
5. 하네스(이 플러그인 · vibe 확장) 자체의 실수면 프로젝트를 고치지 말고 사용자에게 알린다: `하네스 규칙으로 올릴 것: …` (하네스 저장소에 이슈/PR 로).

## 사람에게 보이는 글 문체

PR 본문, 증명 보고서 댓글의 머리말, 관문 · 완료 보고처럼 **사람이 읽는 글**에 적용한다. spec · 코드 · 화면 버튼 이름은 그대로 두고, 사람용 설명에서만 풀어 쓴다.

- 가운뎃점(·)으로 명사를 잇지 않는다. 조사와 쉼표로 문장을 쓴다 («증명 · 기술 정보» 같은 고정 제목은 예외).
- 괄호는 한 겹만. 문장 끝의 «»와 괄호를 겹치지 않는다.
- 사람용 칸(`## What changed`, `## 확인해 주실 것`)에는 내부 용어(SC, JUDGE, drive, 관문, N/A 같은 증명 절차 말과 코드 이름)를 쓰지 않는다. 용어집의 쉬운 풀이로 푼다.
- 용어집 말을 처음 쓸 때는 «쉬운 말(원래 용어)» 꼴로 한 번 풀어 쓴다.
- 존댓말(«~합니다»). 과정 기록 대신 «무엇이 바뀌었나» 를 적는다.
- 현재 호스트의 프로젝트 지침(Codex는 `AGENTS.md`, Claude Code는 `CLAUDE.md`)에 «PR · 사람에게 보이는 글 문체» 절이 있으면 그쪽이 우선한다.

## 최종 출력

```text
[vibe NNN] 보고서: <evidenceDir>/<runId>/<feature-id>/index.html
JUDGE PASS · SC n건 · N/A n건
공통 검사: <✅ … · ⚠ base 에서도 실패 n건 | 설정 없음>
의미 검토(judge): <문제 없음 | SC-00x — …>
이번에 막은 것: <규칙 n건 | 없음>
SC 표 의미 검토 필요 — 근거가 SC 문장을 재는지 사람이 확인
모델: judgment=<…> build=<…> run=<…>
됐다 → PR / 머지해 → merge
```
