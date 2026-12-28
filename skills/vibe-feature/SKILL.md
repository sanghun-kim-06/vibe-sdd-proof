---
name: vibe-feature
description: 말로 기능을 요청하면 명령어 없이 끝까지 진행해 증명 보고서와 PR 까지 낸다. 중복·접점 확인 → 전용 worktree → Spec Kit(specify → clarify → plan → tasks → analyze → implement, 맥락이 이어지는 앞단은 묶어서) → 성공 기준(SC)별 증명 보고서 → «됐다» 면 PR. 사람은 쉬운 질문과 확인에만 답한다. 조사만 필요하면 vibe-research.
when_to_use: 사용자가 새 기능, 새 화면, 동작이 바뀌는 변경을 말로 시킬 때 쓴다. 예 — «로그인 붙여서 내보내기 만들어줘», «여기에 필터 추가해줘», «새 화면 하나 만들어봐», «이런 기능 가능해?», «기능 추가하자», «바이브로 하나 더». 쓰지 않는 때 — 단순 질문이나 설명(«이 함수 뭐야»), 기능과 상관없는 오타나 한 줄 고침, 조사만 필요한 요청(그때는 vibe-research), 설치와 환경 점검(vibe-setup, vibe-doctor).
---

# vibe-feature — 입구

사용자는 명령어를 모른다. 너는 Spec Kit 단계를 알아서 고르고, 사람이 판단할 곳에서만 **쉬운 말로** 묻는다.
Spec Kit 명령 이름(`/speckit-…`)을 사용자에게 시키지 않는다.

- `X` = `.specify/extensions/vibe` — 프로젝트에 설치된 vibe 확장(증명 도구). 없으면 아래 설정 안내를 따른다.
- `R` = `docs/research` — `vibe-research` 가 남긴 조사 문서 목차(`R/INDEX.md`)와 문서. 0-0 에서만 읽는다.
- `P` = 이 배포본의 루트 (찾는 법은 호스트 파일) — 예시 · 질문 같은 온보딩 문서를 읽을 때만 쓴다 (에이전트 · 문서에 넘기지 않는다).
- `vibe.config.json` 이 없어도 설정(`vibe-setup`)을 안내하고 멈춘다. 부르는 이름은 호스트 파일.
- 에이전트에게 넘기는 명령 · 문서에 적게 하는 명령은 **프로젝트 기준 경로만** — vibe 도구는 `X/…`, 판정은 `/speckit.vibe.proof`. 플러그인 설치 경로 · 내 PC 절대경로를 넘기지 않는다 (plan · tasks 뒤 hook 이 잡는다).
- 증명(SC 형식 확인 · drive 뼈대 · 판정 · 보고서)은 **Spec Kit hook 이 자동으로** 한다: specify/clarify 뒤 `speckit.vibe.check-spec`, tasks 뒤 `speckit.vibe.scaffold`, implement 뒤 `speckit.vibe.proof`. 너는 hook 결과를 읽기만 한다.
- **호스트 파일.** 시작할 때 지금 호스트의 파일 하나만 읽는다 — Codex는 `hosts/codex.md`, Claude Code · Cursor는 `hosts/claude-code-cursor.md`. 역할 호출 방법 · Spec Kit 스킬 위치 · 프로젝트 지침 파일이 여기 있다.
- **그때만 읽는 파일** (이 스킬 폴더 기준): 헌법이 비었을 때(0-G)와 «헌법 고치자» → `P/skills/vibe-setup/constitution.md` · «됐다»(7 ship) → `ship.md` · 교정 순간 → `correct.md` · `[PM 전달]` 을 받았거나 네가 PM 이면 → `relay.md` · `workers.enabled`(`node X/tools/workers.cjs` 로 확인)가 `true`인 원본 Git 저장소의 Claude Code·Codex 또는 공유 Unity 모드의 Codex → `workers.md` (`workers.mode` 가 `session` 이면 → `session.md`). `X/tools/workers.cjs` 가 없으면 프로젝트에 설치된 확장이 0.9 보다 옛 버전이라 개인 설정을 읽지 못한다. 이때 원본 저장소의 프로젝트 루트에 `vibe.config.local.json` 이 있으면, 개인 설정이 적용되지 않으니 `vibe-setup` 을 다시 돌려 확장을 올려야 한다고 사용자에게 먼저 알린다. 없으면 `vibe.config.json` 의 값을 쓴다.
- **자동 트리거.** Claude Code 플러그인에는 `hooks/hooks.json` 과 `hooks/user-prompt-submit.cjs` 가 들어 있다. 프로젝트에 `vibe.config.json` 이나 `.specify/` 가 있으면, 말로 하는 요청마다 «이 프로젝트는 기능 요청을 이 스킬의 흐름으로 처리한다» 는 안내 한 단락이 프롬프트에 붙는다(`/` 명령 · 짧은 확인 답은 그대로 통과). 이 스킬을 부를지는 그래도 네가 판단한다.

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
  8. **교정 순간** — `correct.md`
- 질문은 현재 호스트의 질문 도구로 선택지와 추천을 보낸다. 도구가 없으면 채팅으로 묻고 답을 기다린다. 전문 용어 대신 사용자가 화면에서 보게 될 말로.
- 헌법(프로젝트 원칙)이 비어 있으면 기능 하나에 **한 번만** 묻는다 (`P/skills/vibe-setup/constitution.md` «기능 흐름에서»). 거절 · 침묵이면 이번 기능은 그대로 진행하고 다시 묻지 않는다.
- 관문은 명시적 승인으로만 통과. 침묵 · 다른 이야기 · 에이전트 요약은 승인이 아니다.
- **사용자가 PM 창에서 한 말은 이 창에서 한 말과 똑같이 친다.** `[PM 전달]` 로 시작하는 글을 받으면 `relay.md` 대로 원문을 확인한다. 원문이 확인되면 승인도 그대로 통한다.
- **맥락이 이어지는 단계는 한 judge 호출로 묶는다** (아래 «단계 묶음»). 관문 · 생성/검증 경계는 넘지 않는다.
- 커밋 · 푸시 · PR · 머지는 사용자가 말할 때만.

## 0-0 사전 확인 (중복·접점)

새 기능 번호를 잡기 전에 «이미 있는가» 부터 본다. 기존 코드가 쌓인 프로젝트에 얹으면 제일 비싼 실수가 같은 화면을 두 번 만드는 것이고, `0 준비`(`bootstrap.cjs launch`) 뒤에는 worktree · 브랜치 · DB · 포트가 이미 생겨 되돌리기가 번거롭다. 그래서 **`0 준비` 앞에서** 확인한다.

1. **`specs/INDEX.md` 를 먼저 읽는다** (있으면). `NNN-slug: 한 줄 요약` 한 줄/기능이라 20개여도 20줄 — 컨텍스트를 거의 먹지 않는다.
   - **`docs/research/INDEX.md` 도 같이 읽는다** (있으면). `YYYY-MM-DD-slug.md: 한 줄` 한 줄/리서치라 역시 거의 먹지 않는다. 인덱스 한 줄이 이번 요청과 닿을 때만 그 문서 하나를 열어 읽는다 (전부 읽지 않는다).
2. 인덱스가 없거나, 인덱스만으로 «설치 전부터 있던 코드» · 이번 요청과 겹치는 곳을 지울 수 없으면 **일회용 `Explore` 서브에이전트 1회** (읽기 전용, 프로젝트 루트). 호스트 파일에 다른 방법이 있으면 그것으로. 빈 프로젝트(`specs/` 도 소스도 없음)면 띄우지 않고 결과를 `새 기능` 으로 두고 바로 0 준비로.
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

## Herdr 워커로 기능 넘기기 (선택)

전체 기능 흐름에서 0-0을 마친 뒤, 위 조건에 맞으면 `workers.md`에 따라 0 준비와 워커 시작을 맡는다. 워커가 요청을 받으면 이 대화에서는 관문과 결과를 중계한다. worktree 모드는 해당 기능의 폴더에서 이어 가고, 공유 Unity 모드는 현재 프로젝트를 그대로 사용한다. 워커는 전달받은 준비 상태에서 시작한다. 작은 수정은 아래 절을 따른다.

`workers.mode`가 `session`이면 Herdr를 쓰지 않는다. `session.md`에 따라 새 세션을 열어 넘긴다.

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
| T4 | run → 너 | «됐다» → `ship.md` 그대로 (PR 제목 `fix(NNN): <한 줄>`) |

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
- **구현은 phase 마다 끊는다**: tasks 의 phase 하나에 builder 호출 하나, 다음 phase 는 **새 builder** 로 (앞 builder 를 이어 쓰지 않는다). 한 builder 에 tasks 전체를 맡기면 길어진 맥락을 매번 다시 읽어 비싸다. 증명 hook 은 마지막 phase 의 builder 만 돌린다.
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

## 채점 기준 잠그기

구현하는 쪽이 채점 기준을 바꿔 통과하지 못하게 `run-proof` 와 `ship-check` 가 검사 설정 · 승인된 스펙(SC · FR) · 기존 테스트의 기대값을 기준과 비교한다. **`lock.cjs approve` 는 너(메인 채팅)만, 사용자가 명시적으로 승인한 직후에만** 부른다. 역할 에이전트에게 맡기지 않는다. 커밋 전에 기록한다.

1. **spec 관문에서 «승인» 을 받으면** (말을 바꾼 것까지 반영한 뒤) `node X/tools/lock.cjs approve --specs <NNN-dir> --gate spec`. 작은 수정도 수정 관문(T1-G) 승인 뒤에 똑같이 한다. 이 기록이 없으면 새 스펙은 증명되지 않는다. PM 창에서 받은 승인이면 `--from <PM 세션 id>` 를 붙인다 (`relay.md`).
2. 승인 뒤 스펙이 바뀌어 `JUDGE FAIL` 이 나면 전후를 보이고 다시 승인받아 1 을 한 번 더 한다. 승인하지 않으면 스펙을 되돌린다.
3. 검사 설정 · 기존 테스트 · 잠근 파일이 바뀌었으면 도구가 찍은 전후로 묻는다:

```text
[vibe NNN] 채점 기준이 바뀌었어 — 확인해 줘
1. <무엇>: <파일>
   전: <…>
   후: <…>
   바꾼 이유: <…>
```

   선택지 «되돌리고 코드를 고치기 (추천)» / «이 변경은 맞아». 맞다고 하면 항목마다 `node X/tools/lock.cjs approve --specs <NNN-dir> --id "<항목 id>" --reason "<이유>"`. 승인한 사람이 개발자가 아니어도 PR 까지는 만들고, PR 에 «개발자 확인 필요» 로 남긴다 (`ship.md` 2).

## 역할별 모델

너(메인 채팅)는 오케스트레이터다. 단계는 역할 에이전트에 맡기고 요약만 보고 다음을 정한다.
시작할 때 한 번: `node X/tools/models.cjs` → `{"host","judgment","build","run"}`.

| 역할 | 에이전트 | 맡는 것 |
|---|---|---|
| judgment | `vibe-judge` | specify+clarify · plan · tasks+analyze · 의미 검토 · 교정 설계 |
| build | `vibe-builder` | implement (drive TODO 포함) · 교정 검사 만들기 |
| run | `vibe-runner` | bootstrap · 증명 다시 돌리기 · PR |

- 역할을 부르는 도구 · 모델 인자 · Spec Kit 스킬 위치는 호스트 파일 «역할 호출».
- 넘길 것: worktree 절대경로 · NNN · 맡은 묶음 이름 · 0-0 확인 결과(`새 기능` | `기존 NNN 확장`) · 닿는 리서치 문서 경로(있으면) · 읽을 파일 · (specify) 사용자 원문 그대로 · 해당 호스트의 Spec Kit 스킬을 읽고 **그 안의 hook 절차까지** 그대로 따르라는 말.
- 에이전트는 사용자에게 묻지 못한다. `questions` 가 오면 네가 묻고, 답을 붙여 같은 역할에 다시.
- 판정은 hook 이 낸 `JUDGE PASS/FAIL` 로만. 에이전트 요약을 믿지 않는다.

## 단계

| 순서 | 역할 | 할 일 |
|---|---|---|
| 0-0 사전 확인 | 너 (+ Explore 1회) | 새 번호를 잡기 전에 `specs/INDEX.md` + `docs/research/INDEX.md` → 모자라면 일회용 `Explore` 1회. 겹치면 만들기 전에 «기존 기능을 고칠까 / 새로 만들까», 닿는 리서치 문서는 경로로 judge 에 넘긴다 (위 «0-0 사전 확인») |
| 0 준비 | run | `node X/scripts/bootstrap.cjs next` → NNN. `bootstrap.cjs launch --number NNN --slug <slug>` (앱이 만든 worktree 에서 시작한 세션이면 `--here` 를 붙인다, `session.md` «새 세션의 0 준비») → `worktree` · `base`. 이후 작업은 worktree 에서. 원격 base 에 아직 없는 리서치(커밋 · 푸시 안 함)는 bootstrap 이 새 worktree 로 옮긴다 — 출력에 «리서치 n건 … 옮김» 이 있으면 사용자에게 한 줄: «방금 리서치는 이 기능 PR 에 같이 들어가요». judge 에 넘기는 리서치 경로는 **worktree 안** 경로로 |
| 0-G 헌법 | 너 → judgment | 헌법이 비어 있으면 한 번 묻는다. `P/skills/vibe-setup/constitution.md` «기능 흐름에서» 그대로 |
| 1–2 | judgment → 너 | 한 번의 호출로 Spec Kit specify → clarify. 번호 NNN · 짧은 이름 slug (`--number NNN --short-name <slug>`, 브랜치는 이미 있음 — 호스트 파일 «1–2 specify» 가 있으면 따른다). hook 이 SC 형식 확인. 모호성 질문은 네가 묻고 답을 붙여 이어 간다 |
| 2-G | 너 | spec 관문 — judge 가 준 «새로 생긴 말» 도 함께 (아래 «새로 생긴 말 확인») |
| 3 plan | judgment | Spec Kit plan + «SC 증명 수단» 표. 웹 화면은 vibe drive의 `ev.shot`을 쓰고 Unity 네이티브 화면은 Unity drive에서 실행별 SC 이름 PNG를 읽는다. |
| 3-G | 너 | plan 관문 (`gates.plan`) — 끄면 3-T · 4 analyze 와 한 호출 |
| 3-T–4 | judgment → 너 | 한 번의 호출로 Spec Kit tasks → analyze. tasks hook 이 drive 뼈대와 증거 phase 를 넣는다. analyze 는 읽기만 — 고칠 것이 있으면 고칠지 묻는다. judge 가 스스로 메우지 않는다 |
| 5 implement | build | 체크리스트 미완이면 먼저 묻는다. Spec Kit implement 를 **phase 하나씩, 매번 새 builder 로** (증거 phase 의 drive TODO 포함). 넘길 때 맡은 phase 의 task 번호와 «마지막 phase 인지» 를 적는다. 마지막 phase 끝에 hook 이 판정 — `JUDGE FAIL` 이면 같은 builder 가 고치고 hook 판정 다시. 같은 실패 2회면 멈춤 → 교정 순간 |
| 6 보고 | judgment → 너 | judge 에 보고서 SC 표 의미 검토 + `specs/INDEX.md` 에 넣을 한 줄. 어긋남이 있으면 보여 주고 고칠지 묻는다 → 교정 순간 |
| 7 ship | run → 너 | «됐다» → `specs/INDEX.md` 갱신 → `ship.md` 순서. «머지해» → `node X/tools/gh.cjs pr merge <번호> --merge` (저장소 규칙에 막히면 이유를 그대로 알리고 멈춘다. 증명 뒤 코드가 바뀌었다고 막히면 머지하지 않고 알린 뒤 증명부터 다시 한다. `gh` 를 직접 불러 피해 가지 않는다). 머지 뒤 `bootstrap.cjs cleanup` · worktree 정리 제안 |

## 사람에게 보이는 글 문체

PR 본문, 증명 보고서 댓글의 머리말, 관문 · 완료 보고처럼 **사람이 읽는 글**에 적용한다. spec · 코드 · 화면 버튼 이름은 그대로 두고, 사람용 설명에서만 풀어 쓴다.

- 가운뎃점(·)으로 명사를 잇지 않는다. 조사와 쉼표로 문장을 쓴다 («증명 · 기술 정보» 같은 고정 제목은 예외).
- 괄호는 한 겹만. 문장 끝의 «»와 괄호를 겹치지 않는다.
- 사람용 칸(`## What changed`, `## 확인해 주실 것`)에는 내부 용어(SC, JUDGE, drive, 관문, N/A 같은 증명 절차 말과 코드 이름)를 쓰지 않는다. 용어집의 쉬운 풀이로 푼다.
- 용어집 말을 처음 쓸 때는 «쉬운 말(원래 용어)» 꼴로 한 번 풀어 쓴다.
- 존댓말(«~합니다»). 과정 기록 대신 «무엇이 바뀌었나» 를 적는다.
- 프로젝트 지침 파일(호스트 파일)에 «PR · 사람에게 보이는 글 문체» 절이 있으면 그쪽이 우선한다.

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
