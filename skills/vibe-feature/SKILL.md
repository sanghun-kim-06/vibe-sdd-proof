---
name: vibe-feature
description: 구어체 기능 요청을 받아 전용 worktree · DB · 포트 → Spec Kit (specify → clarify → plan → tasks → analyze → implement) → SC별 증명 보고서 → «됐다» 면 PR 까지. "만들어줘", "이런 기능 가능?", "기능 추가", "바이브" 에 쓴다.
---

# vibe-feature

> 상태: 뼈대. 원본 하네스에서 이식 예정.

시작 전 `vibe.config.json` 이 없으면 `/vibe-setup` 을 먼저 안내하고 멈춘다.

| 순서 | 할 일 |
|---|---|
| 0 Bootstrap | 번호 NNN · worktree · DB · 포트 · 서버 (`scripts/bootstrap`) |
| 1 Specify | `/speckit-specify` 에 사용자 말 그대로 |
| 2 Clarify | 질문 있을 때만 멈춤 |
| 3 Plan · Tasks | Polish 에 SC 증명 블록 필수 |
| 4 Analyze | CRITICAL/HIGH 면 멈춤 |
| 5 Implement | 끝나면 drive 실행 + judge |
| 6 Report | `index.html` · JUDGE 결과 · «SC 표 의미 검토 필요» |
| 7 Ship | «됐다» → PR. «머지해» → 머지 |

SC 증명 수단: `screen`(캡처 필수) · `test`(리포트에서 SC id 확인) · `na`(spec 에 미리 표시한 것만).
