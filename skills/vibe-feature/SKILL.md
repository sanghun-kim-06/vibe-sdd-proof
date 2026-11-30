---
name: vibe-feature
description: 구어체 기능 요청을 받아 전용 worktree · DB · 포트 → Spec Kit (specify → clarify → plan → tasks → analyze → implement) → SC별 증명 보고서 → «됐다» 면 PR 까지. "만들어줘", "이런 기능 가능?", "기능 추가", "바이브" 에 쓴다.
---

# vibe-feature

`P` = 이 플러그인 루트 (`${CLAUDE_PLUGIN_ROOT}`). 명령은 프로젝트 루트에서 돌린다.

시작 전: 프로젝트 루트에 `vibe.config.json` 이 없으면 `/vibe-setup` 을 안내하고 멈춘다.

## 진행 규칙

- 관문이 아닌 단계는 «다음?» 묻지 않는다. 끝날 때 한 줄: `[vibe NNN] <단계> 완료 (<모델>) → <파일>`
- 멈추는 때 (Spec Kit 이 사람에게 맡긴 지점과 같다):
  1. specify 의 `[NEEDS CLARIFICATION]` 질문 (최대 3)
  2. clarify 질문 (최대 5, 하나씩)
  3. **spec 관문 — 필수, 끌 수 없음**
  4. **plan 관문 — `gates.plan` (기본 켬)**
  5. analyze 가 고칠 것을 내면 고칠지 여부
  6. implement 전 체크리스트 미완 항목이 있으면 진행 여부
  7. 프로젝트 규칙상 사람 판단이 필요한 결정 · 같은 검증 2회 실패
- 관문은 사용자의 명시적 승인(«좋아» · «승인» 등)으로만 통과한다. 침묵 · 다른 이야기 · 에이전트 요약은 승인이 아니다.
- 한 에이전트 호출에 Spec Kit 단계 하나만. specify 와 clarify 를 합치지 않는다.
- 커밋 · 푸시 · PR · 머지는 사용자가 말할 때만.

## 관문 출력

spec 관문 (clarify 뒤):

```text
[vibe NNN] spec 확인 — specs/NNN-…/spec.md
SC: 번호 · 문장 (전부)
요구사항: FR 번호 · 한 줄 (전부)
에이전트가 정한 가정: Assumptions 전부 — 사용자에게 보이는 동작에 영향이 있는 것은 ⚠
아직 열린 것: 남은 [NEEDS CLARIFICATION] · analyze 예고
승인하면 plan 으로. 고칠 곳이 있으면 말해 줘.
```

plan 관문 (plan 뒤, `gates.plan` 이 켜져 있을 때):

```text
[vibe NNN] plan 확인 — specs/NNN-…/plan.md
만들/바꿀 파일 · 주요 기술 선택 · 데이터 · 외부 의존 추가 여부
SC 증명 수단 표: SC / screen|test|na / 어떻게
  ⚠ 문장이 «화면에 보인다» 인데 test 로 잡힌 SC 는 표시해서 보여 준다
위험 · 되돌리기 어려운 것
승인하면 tasks 로.
```

수정 요청이 오면 judge 에 그대로 넘겨 고치고, 같은 관문을 다시 보여 준다.

## 역할별 모델 (오케스트레이션)

너(메인 채팅)는 **오케스트레이터**다. 단계를 직접 하지 말고 역할 에이전트에 맡기고, 돌아온 요약만 보고 다음을 정한다.

시작할 때 한 번: `node "P/tools/models.cjs"` → `{"host":…, "judgment":…, "build":…, "run":…}` (에러면 `/vibe-setup` 안내하고 멈춤)

| 역할 | 에이전트 | 맡는 단계 |
|---|---|---|
| judgment | `vibe-judge` | specify · clarify 질문 · plan · tasks · analyze · 의미 검토 |
| build | `vibe-builder` | implement (phase 단위) · 테스트 · drive TODO 채우기 |
| run | `vibe-runner` | bootstrap · scaffold · restart · 테스트 리포트 · run-proof · PR |

- 부르는 법
  - Claude Code: Agent 도구, `subagent_type` 은 위 에이전트, `model` 은 그 역할 값.
  - Cursor: Task 도구, 에이전트 이름은 같고 `model` 에 그 역할의 slug 를 그대로.
  - 값이 `inherit` 이면 `model` 을 빼고 부른다. `auto` 는 Cursor 에 그대로 넘긴다.
  - 그 모델로 부르기가 실패하면(권한 · 없는 모델) 한 번만 `inherit` 으로 다시 부르고, 최종 출력에 «<역할> 모델 실패 → inherit» 을 적는다.
- 넘길 것: 작업 폴더(worktree 절대경로) · NNN · 단계 · 읽을 파일 · (specify 면) 사용자 원문 그대로 · Spec Kit 스킬 경로(`.claude/skills/speckit-<단계>/SKILL.md` — 읽고 그대로 따르라고).
- 에이전트는 사용자에게 묻지 못한다. `questions` 가 오면 네가 AskUserQuestion 으로 묻고, 답을 붙여 같은 역할로 다시 맡긴다.
- 서로 다른 파일을 건드리는 phase 는 builder 여럿을 동시에 띄워도 된다. 같은 파일이면 순서대로.
- 에이전트 요약을 그대로 믿지 말고, 판정은 run-proof 결과로만 한다.

## 단계

| 순서 | 역할 | 할 일 |
|---|---|---|
| 0 Bootstrap | run | `node "P/scripts/bootstrap.cjs" next` 로 번호 NNN (specs · 브랜치 · worktree · 진행 중 상태를 모두 피함). `bootstrap.cjs launch --number NNN --slug <slug>` → `worktree` · `base`. 이후 모든 작업은 worktree 에서 |
| 1 Specify | judgment → 너 | `speckit-specify` 를 따라 spec 작성. 번호는 NNN, 짧은 이름은 slug (Spec Kit 스크립트 `--number NNN --short-name <slug>`; 브랜치는 이미 있으니 새로 만들지 않음). SC 는 `- **SC-001**: …`. `[NEEDS CLARIFICATION]` 은 questions 로 → 네가 묻고 → judge 가 반영 |
| 2 Clarify | judgment → 너 | **따로 한 번 더** judge 에 `speckit-clarify` 의 모호성 스캔만 맡겨 질문 목록(최대 5, 선택지 포함)을 받는다. 네가 하나씩 묻고, 답을 모아 judge 가 spec 에 반영. 질문 0개여도 다음 관문은 거친다 |
| 2-G spec 관문 | 너 | 위 «관문 출력». 승인 전엔 plan 으로 가지 않는다 |
| 3 Plan | judgment | `speckit-plan`. 넘길 때 «증거 블록» 절을 그대로 붙인다 — plan 에 SC 증명 수단 표(SC / screen·test·na / 어떻게)를 넣고, 화면 증명은 하네스 drive(`drive-scaffold` 가 만드는 파일 · `ev.shot`)로만. 자체 drive · 고정 캡처 경로를 만들지 않게 |
| 3-G plan 관문 | 너 | `gates.plan` 이 켜져 있으면 «관문 출력». 꺼져 있으면 한 줄 요약만 |
| 3-T Tasks | judgment | `speckit-tasks`. Polish 에 «증거 블록» 필수 |
| 4 Analyze | judgment → 너 | `speckit-analyze` (읽기만). 결과를 보여 주고, 고칠 것이 있으면 고칠지 묻는다. CRITICAL/HIGH 는 고치기 전 진행 금지. judge 가 스스로 메우지 않는다 |
| 5 Implement | build (+run) | 체크리스트 미완이 있으면 먼저 진행 여부를 묻는다. phase 마다 builder. 끝나면 run: `bootstrap.cjs restart --number NNN` → 테스트 JSON 리포트 → `drive-scaffold` (없으면) → builder 가 drive TODO 채움 → run: `run-proof` |
| 6 Report | judgment → 너 | judge 에 보고서 SC 표 의미 검토를 맡겨 (근거가 SC 문장을 재는지), 결과와 함께 아래 최종 출력 |
| 7 Ship | run | «됐다» → 커밋(미커밋 시) · push · `gh pr create`. «머지해» → `gh pr merge`. 머지 뒤 `bootstrap.cjs cleanup` 과 worktree 정리 제안 |

`JUDGE FAIL` 이면 실패 줄을 builder 에 넘겨 고치고 다시 run-proof. 같은 실패 2번이면 멈춤.

## 증거 블록 (tasks Polish)

1. `node "P/tools/drive-scaffold.cjs" --id <feature-id> --specs <NNN-dir>` — SC 마다 TODO check 생성
2. SC 마다 수단을 정해 TODO 를 채운다
   - `screen`: drive 에서 화면 동선 → `ev.shot` → `shots: [file]`
   - `test`: vitest/pytest 테스트 이름에 SC id (`SC-002 …`, 파이썬은 `test_SC002_…`). JSON 리포트를 `vibe.config.json` 의 `testReports` 경로로 출력
   - `na`: spec 에 `[N/A: 이유]` 가 있는 SC 만. 구현 중에 붙이지 않는다
3. 근거 숫자 · 결과를 추정으로 채우지 않는다

## 증거 실행

```text
node "P/tools/run-proof.cjs" --specs <NNN-dir>
```

drive 를 찾아 돌리고 judge 한다. `JUDGE FAIL` 이면 미완료. 고쳐서 다시.

## 최종 출력

```text
[vibe NNN] 보고서: <evidenceDir>/<runId>/<feature-id>/index.html
JUDGE PASS · N/A n건
의미 검토(judge): <문제 없음 | SC-00x 근거가 문장과 어긋남 — …>
SC 표 의미 검토 필요 — 근거가 SC 문장을 재는지 사람이 확인
모델: judgment=<…> build=<…> run=<…>
됐다 → PR / 머지해 → merge
```
