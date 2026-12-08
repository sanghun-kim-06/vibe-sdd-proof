# vibe-feature — Claude Code · Cursor

- `P`: 해당 플러그인 루트.
- 설정 안내: `/vibe-setup`.
- 프로젝트 지침 파일: `CLAUDE.md` (없으면 `AGENTS.md`).

## 역할 호출

- Claude Code: Agent 도구, `subagent_type` = 에이전트, `model` = 역할 값. Cursor: Task 도구, `model` = slug. `inherit` 이면 `model` 생략. 모델 호출 실패 시 한 번만 `inherit` 으로 다시, 최종 출력에 적음.
