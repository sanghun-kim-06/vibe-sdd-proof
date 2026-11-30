---
name: vibe-feature
description: 구어체 기능 요청을 받아 전용 worktree · DB · 포트 → Spec Kit (specify → clarify → plan → tasks → analyze → implement) → SC별 증명 보고서 → «됐다» 면 PR 까지. "만들어줘", "이런 기능 가능?", "기능 추가", "바이브" 에 쓴다.
---

# vibe-feature

`P` = 이 플러그인 루트 (`${CLAUDE_PLUGIN_ROOT}`). 명령은 프로젝트 루트에서 돌린다.

시작 전: 프로젝트 루트에 `vibe.config.json` 이 없으면 `/vibe-setup` 을 안내하고 멈춘다.

## 진행 규칙

- 단계마다 «다음?» 묻지 않는다. 끝날 때 한 줄: `[vibe NNN] <단계> 완료 → <파일>`
- 멈추는 때: clarify 질문 · 프로젝트 규칙상 사람 판단이 필요한 결정 · 같은 검증 2회 실패.
- 커밋 · 푸시 · PR · 머지는 사용자가 말할 때만.

## 단계

| 순서 | 할 일 |
|---|---|
| 0 Bootstrap | 다음 번호 NNN (`specs/` 의 최대 번호 + 1). `node "P/scripts/bootstrap.cjs" launch --number NNN --slug <slug>` → 출력의 `worktree` 로 이동, 이후 모든 작업은 거기서 |
| 1 Specify | `/speckit-specify` 에 사용자 말 그대로. 번호는 bootstrap 과 같은 NNN, 짧은 이름은 slug 로 (Spec Kit 스크립트 `--number NNN --short-name <slug>`; 브랜치는 이미 있으니 새로 만들지 않는다). Success Criteria 는 `- **SC-001**: …` 형식. 자동화 못 하는 SC 는 사람이 정해 `[N/A: 이유]` |
| 2 Clarify | `/speckit-clarify`. 질문 있을 때만 사용자 대기 |
| 3 Plan · Tasks | `/speckit-plan` → `/speckit-tasks`. Polish 에 아래 «증거 블록» 필수 |
| 4 Analyze | `/speckit-analyze`. CRITICAL/HIGH 면 멈춤 |
| 5 Implement | `/speckit-implement`. 끝나면 서버를 새 코드로: `node "P/scripts/bootstrap.cjs" restart --number NNN` → 테스트 JSON 리포트 → «증거» 실행 |
| 6 Report | 아래 최종 출력 |
| 7 Ship | «됐다» → 커밋(미커밋 시) · push · `gh pr create`. «머지해» → `gh pr merge`. 머지 뒤 `bootstrap.cjs cleanup` 과 worktree 정리 제안 |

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
SC 표 의미 검토 필요 — 근거가 SC 문장을 재는지 사람이 확인
됐다 → PR / 머지해 → merge
```
