---
name: vibe-doctor
description: vibe-sdd-proof 환경 점검. vibe-setup 의 확인 항목만 다시 돌려 빠진 것 · 깨진 것을 표로 보여 준다. 고치지는 않는다. "/vibe-doctor", "vibe 안 돼", "환경 점검" 에 쓴다.
---

# vibe-doctor

`P` = 이 플러그인 루트 (`${CLAUDE_PLUGIN_ROOT}`). 읽기만 한다. 고치지 않는다.

| 항목 | 확인 |
|---|---|
| git | `git --version` · 저장소 안인지 |
| gh | `gh auth status` |
| node ≥ 18 | `node --version` |
| uv | `uv --version` |
| Spec Kit | `.specify/` 있음 · `/speckit-*` 스킬 있음 |
| 설정 | `vibe.config.json` 있음 · JSON 파싱됨 · `specsDir` 실재 |
| 모델 | `node "P/tools/models.cjs" --table` 이 에러 없이 나옴 |
| 라우팅 | `CLAUDE.md` 또는 `AGENTS.md` 에 vibe-feature 라우팅 줄 |
| playwright | 서버가 설정된 경우만: 프로젝트에서 `require('playwright')` 됨 |
| 진행 중 기능 | `node "P/scripts/bootstrap.cjs" status --number <N>` (stateDir 의 *.json 마다) → `doctor` |
| 판정기 | `node "P/scripts/self-test.cjs"` |

출력: 항목 / ok·fail / 고치는 법 (명령 한 줄 또는 `/vibe-setup`).
