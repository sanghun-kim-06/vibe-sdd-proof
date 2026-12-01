---
name: vibe-doctor
description: vibe-sdd-proof 환경 점검. vibe-setup 의 확인 항목만 다시 돌려 빠진 것 · 깨진 것을 표로 보여 준다. 고치지는 않는다. "/vibe-doctor", "vibe 안 돼", "환경 점검" 에 쓴다.
---

# vibe-doctor

`X` = `.specify/extensions/vibe` (프로젝트에 설치된 vibe 확장), `P` = 플러그인 루트. 읽기만 한다. 고치지 않는다.

| 항목 | 확인 |
|---|---|
| 준비물 | `P/install/check.ps1` (Windows) · `P/install/check.sh` — 표를 그대로 보여 줌 |
| git | `git --version` · 저장소 안인지 |
| gh | `gh auth status` |
| node ≥ 18 | `node --version` |
| uv | `uv --version` |
| Spec Kit | `.specify/` 있음 · `/speckit-*` 스킬 있음 |
| vibe 확장 | `X/extension.yml` 있음 · `.specify/extensions.yml` hooks 에 `speckit.vibe.*` 5개 · `.claude/skills/speckit-vibe-*` 4개. 파일은 있는데 이 대화의 스킬 목록에 없으면 «새 대화에서 시작» 안내 |
| 브라우저 | 화면 증명을 쓰면 `loadChromium().launch()` 로 한 번 띄워 봄 (내장 → chrome → msedge) |
| 교정 표 | `CLAUDE.md` 또는 `AGENTS.md` 에 `## 규칙 ↔ 막는 곳` |
| pstack | 있으면 correct 를 pstack 으로 (없어도 ok) |
| 설정 | `vibe.config.json` 있음 · JSON 파싱됨 · `specsDir` 실재 |
| 인덱스 | `specs/INDEX.md` 있으면 `specs/NNN-*` 폴더 수와 줄 수를 비교 — 다르면 한 줄만 알림 (고치지 않음) |
| 모델 | `node X/tools/models.cjs --table` 이 에러 없이 나옴 |
| 라우팅 | `CLAUDE.md` 또는 `AGENTS.md` 에 vibe-feature 라우팅 줄 |
| playwright | 서버가 설정된 경우만: 프로젝트에서 `require('playwright')` 됨 |
| 진행 중 기능 | stateDir 의 `*.json` 마다 `bootstrap.cjs status --number <N>` (작은 수정 `<N>-<slug>.json` 은 `--tweak --slug <slug>`) → `doctor` |
| PR 보고서 | 출시한 PR 에 «증명 보고서» 댓글이 있는지 · `vibe-proof` 브랜치에 캡처가 있는지 |
| 판정기 | `node X/scripts/self-test.cjs` |

출력: 항목 / ok·fail / 고치는 법 (명령 한 줄 또는 `/vibe-setup`).
