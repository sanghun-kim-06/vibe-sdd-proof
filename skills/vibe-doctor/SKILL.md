---
name: vibe-doctor
description: vibe-sdd-proof 환경 점검. vibe-setup 의 확인 항목만 다시 돌려 빠진 것 · 깨진 것을 표로 보여 준다. 고치지는 않는다. "/vibe-doctor", "vibe 안 돼", "환경 점검" 에 쓴다.
---

# vibe-doctor

`X` = `.specify/extensions/vibe` (프로젝트에 설치된 vibe 확장), `P` = 배포본 루트. Codex에서는 이 스킬 파일의 실제 경로에서 `skills/vibe-doctor/SKILL.md` 를 뺀 경로다. 읽기만 한다. 고치지 않는다.

| 항목 | 확인 |
|---|---|
| 준비물 | Codex는 `vibe-setup` 의 `hosts/codex.md` 1 절차를 따른다. Claude Code와 Cursor는 `P/install/check.ps1` (Windows) 또는 `P/install/check.sh`로 확인한다. |
| git | `git --version` · 저장소 안인지 |
| PR (GitHub · Gitea) | `node X/tools/gh.cjs auth status`를 확인한다. 로컬 설치와는 별도 항목이다. |
| node ≥ 18 | `node --version` |
| 공용 Spec Kit CLI | `specify --version`. `uv`는 CLI를 설치할 때 필요한 도구다. |
| Spec Kit | `.specify/` 와 호스트의 `speckit-*` 스킬 확인. Codex는 `.agents/skills/speckit-specify/SKILL.md` 및 `codex --version` 확인 |
| vibe 확장 | `X/extension.yml` 있음 · `.specify/extensions.yml` hooks 에 `speckit.vibe.*` 5개 · 호스트의 `speckit-vibe-*` 스킬 4개(Codex는 `.agents/skills/`). 파일은 있는데 이 대화의 스킬 목록에 없으면 «새 대화에서 시작» 안내 |
| 브라우저 | 화면 증명을 쓰면 `loadChromium().launch()` 로 한 번 띄워 봄 (내장 → chrome → msedge) |
| 교정 표 | `CLAUDE.md` 또는 `AGENTS.md` 에 `## 규칙 ↔ 막는 곳` |
| pstack | 있으면 correct 를 pstack 으로 (없어도 ok) |
| 설정 | `vibe.config.json` 있음 · JSON 파싱됨 · `specsDir` 실재 |
| 개인 설정 | `vibe.config.local.json` 이 있으면 `node X/tools/workers.cjs` 가 에러 없이 나오고 `localFile` 이 그 파일인지, `git check-ignore vibe.config.local.json` 이 통과하는지. `workers.cjs` 가 없으면 옛 확장이라 이 파일이 무시된다 → `vibe-setup` 다시. 개인 파일이 없으면 ok |
| 인덱스 | `specs/INDEX.md` 있으면 `specs/NNN-*` 폴더 수와 줄 수를 비교 — 다르면 한 줄만 알림 (고치지 않음) |
| 모델 | `node X/tools/models.cjs --table` 이 에러 없이 나옴 |
| 워커 | `node X/tools/workers.cjs`의 `enabled`가 `true`일 때 확인한다. `mode`가 `session`이면 Herdr 확인 없이 ok. 그 밖에는 Claude Code는 `hc --help`를 확인한다. Codex는 `codex --version`과 `hc ls --json`을 확인한다. Codex의 `worktree` 모드에서는 `worktree.enabled`와 `worktree.base`가 가리키는 Git 기준 커밋도 확인한다. |
| 라우팅 | `CLAUDE.md` 또는 `AGENTS.md` 에 vibe-feature 라우팅 줄 |
| playwright | 서버가 설정된 경우만: 프로젝트에서 `require('playwright')` 됨 |
| 진행 중 기능 | stateDir 의 `*.json` 마다 `bootstrap.cjs status --number <N>` (작은 수정 `<N>-<slug>.json` 은 `--tweak --slug <slug>`) → `doctor` |
| PR 보고서 | 출시한 PR 에 «증명 보고서» 댓글이 있는지 · `vibe-proof` 브랜치에 캡처가 있는지 |
| 판정기 | `node X/scripts/self-test.cjs` |

출력: 항목 / ok·fail / 고치는 법 (명령 한 줄 또는 Codex의 `$vibe-sdd-proof:vibe-setup` / 플러그인 호스트의 `/vibe-setup`).
