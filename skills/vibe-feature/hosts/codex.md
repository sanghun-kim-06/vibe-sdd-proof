# vibe-feature — Codex

- `P`: 이 스킬의 실제 경로에서 `skills/vibe-feature/SKILL.md` 를 뺀 경로.
- 설정 안내: `$vibe-sdd-proof:vibe-setup`.
- 프로젝트 지침 파일: `AGENTS.md` (교정 규칙 표 · 문체 절).

## 0-0 사전 확인

- `Explore` 대신 읽기 전용 탐색 역할을 쓰고, 위임이 불가능하면 같은 범위를 직접 읽는다.

## Herdr 워커

`workers.enabled`가 켜져 있으면 공통 `workers.md`의 Codex 절을 따른다. `workers.mode: "shared-unity"`에서는 열린 Unity 프로젝트 공유 절을 사용한다. 워커에서도 이 호스트 파일을 사용한다. 워커 자체 모델은 `workers.codexModel`로 선택하고, 역할별 모델은 `models`에서 읽는다.

## 역할 호출

- 사용할 수 있는 위임 도구로 역할 하나씩 실행한다. 각 호출에 `P/agents/vibe-judge.md`, `vibe-builder.md`, `vibe-runner.md` 중 해당 역할의 본문을 실어 보낸다. 모델을 상속할 때는 모델 인자를 생략한다. 호스트가 위임이나 모델 지정을 지원하지 않으면, 가능한 경우 모델을 상속하고 위임할 수 없는 단계는 직접 수행한다. 구현과 검증은 별도 단계로 진행하고 검증에서 증명 파일과 판정 도구의 결과를 다시 읽는다.
- 작업 대상 worktree에서 `.agents/skills/speckit-<단계>/SKILL.md` 를 읽는다. hook의 `speckit.vibe.<이름>` 은 `.agents/skills/speckit-vibe-<이름>/SKILL.md` 다. 현재 세션에서 스킬 호출이 안 되면 그 파일을 읽고 실행한다. 강제 hook은 파일이나 실행 결과까지 확인한 뒤 진행한다.

## 1–2 specify

- 신규 기능은 `SPECIFY_FEATURE_DIRECTORY=<specsDir>/NNN-<slug>` 로 넘기고 `.specify/feature.json` 에 같은 경로가 적혔는지 확인한다. 기존 기능은 기존 spec 폴더. Git 확장의 브랜치 hook 이 있으면 현재 브랜치를 `GIT_BRANCH_NAME` 으로 넘기고 `--allow-existing-branch`(PowerShell `-AllowExistingBranch`)를 붙인 뒤, 돌려받은 브랜치가 현재 브랜치와 같은지 확인한다.

## 출시

- 확장 스킬 경로는 `.agents/skills/speckit-vibe-*` 다.
