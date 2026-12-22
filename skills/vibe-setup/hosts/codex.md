# vibe-setup — Codex

`SKILL.md` 의 절 번호를 그대로 쓴다. 직접 부를 때는 `$vibe-sdd-proof:vibe-setup`을 사용한다. Spec Kit 스킬은 `.agents/skills/`에서 찾는다.

## 0. 배포본과 vibe 스킬 연결

1. 현재 스킬 파일의 실제 경로에서 `skills/vibe-setup/SKILL.md`를 제외해 배포본 루트 `P`를 찾는다. `P/install/codex.cjs`와 이 스킬 파일이 있는지 확인한다. 이 방법으로 찾을 수 없으면 사용자에게 배포본 경로를 묻는다.
2. 대상 폴더의 `.agents/skills/`에서 `vibe-setup`, `vibe-doctor`, `vibe-feature`, `vibe-research`가 연결되어 있고 각 `SKILL.md`를 읽을 수 있는지 확인한다. 연결이 빠졌다면 Node.js 18 이상을 확인하고, 배포본과 대상의 실제 경로를 `dist`와 `target`으로 잡아 아래 명령을 실행한다. 이름이 같은 기존 스킬과 충돌하면 설치기의 오류를 확인하고 기존 파일을 보존한다.

   macOS · Linux

   ```bash
   node "$dist/install/codex.cjs" "$target"
   ```

   Windows PowerShell

   ```powershell
   node (Join-Path $dist 'install/codex.cjs') $target
   ```

## 1. 도구

- 먼저 2절과 2-1을 기준으로 대상 프로젝트의 Spec Kit 초기화, Codex 통합, vibe 확장과 훅 등록 상태를 확인한다. 등록할 항목이 없으면 `specify` 버전 검사와 공용 설치 명령을 모두 건너뛴다. 프로젝트 설정 파일과 로컬 스킬 연결만 남아 있어도 공용 설치는 필요 없다.
- 등록할 항목이 있을 때만 `specify --version`을 실행한다. 성공하면 그 CLI로 2절을 진행한다. `uv`가 없어도 공용 설치 명령을 호출하지 않는다.
- **등록이 필요하고 `specify --version`이 실패할 때만** 공용 설치 스크립트를 실행한다. macOS · Linux에서는 `bash "P/install/specify.sh"`, Windows PowerShell에서는 `& "P/install/specify.ps1"` 중 해당하는 것 하나를 쓴다. 성공하면 출력된 `SPECIFY_EXE=` 실행 경로를 확인하고, 이 경로로 곧바로 2절과 2-1을 이어간다.
- 공용 설치가 실패하면 실패한 단계와 이유를 기록하고 같은 조건에서 설치를 반복하지 않는다. CLI가 정상인데 프로젝트 명령이 실패하면 해당 명령과 프로젝트 설정을 진단한다.
- 프로젝트 감지나 바이브 증명 도구를 실행하는 단계에서는 `node --version`으로 Node.js 18 이상인지 확인한다.
- 이 단계에서는 `gh`나 GitHub 로그인을 요구하지 않는다. 브라우저는 웹 화면 증명을 쓰는 경우에 확인한다. Git은 3절에서 로컬 저장소와 작업 브랜치 사용 여부를 확인할 때 다룬다.

## 2. Spec Kit

- 기존 Git 프로젝트는 초기화나 통합 추가 전에 2-1의 기본 브랜치와 worktree 조건을 확인한다. `.specify/`와 `.agents/skills/speckit-specify/SKILL.md`가 둘 다 있으면 초기화를 건너뛰고 2-1에서 vibe 등록을 확인한다. 기존 Spec Kit 프로젝트에 Codex 스킬이 없으면 `specify integration install codex`로 추가한다.
- Spec Kit를 처음 쓰는 프로젝트에서는 공용 CLI로 `specify init --here --force --non-interactive --integration codex`를 실행한다. Windows PowerShell에는 `--script ps`, Git Bash에는 `--script sh`를 붙인다. 기존 파일과 충돌하면 충돌 내용을 확인하고 보존한다. 로컬 Git 저장소가 없는 프로젝트도 여기서 Spec Kit를 초기화할 수 있다.

## 2-1. vibe 확장

- Git 저장소가 없는 Codex 프로젝트는 대상 폴더에서 로컬 설치를 계속한다.
- 기본 브랜치에 커밋할 Spec Kit 스킬은 `.agents/skills/speckit-*` 다. 로컬 배포본을 가리키는 `vibe-*` 심볼릭 링크는 커밋 대상에서 뺀다.
- Codex에서 바이브 확장 스킬을 등록해야 하는데 `.specify/integration.json`의 기본 통합이 다른 호스트이면, 확장을 추가하거나 다시 등록하기 전에 `specify integration use codex`로 Codex를 기본으로 선택한다. 기존 통합은 설치된 상태로 유지된다. 사용자가 다른 호스트를 기본으로 유지하기로 했다면 기본 통합을 바꾸지 말고 Codex용 확장 등록이 남았다고 알린다.
- 버전이 같아도 `.agents/skills/speckit-vibe-{check-spec,check-paths,scaffold,proof}/SKILL.md` 중 하나가 빠졌으면 확장 등록을 다시 확인한다. 복구가 필요하면 같은 명령으로 갱신한다.

## 2-2. pstack

이미 사용할 수 있는 `correct` 스킬이 있으면 활용한다. 없으면 vibe의 간이 교정 절차로 진행한다. 설치 절차 없이 2-3으로 넘어간다.

## 3. Git · GitHub

- 기존 Git 저장소에서 유효한 기본 브랜치를 찾아 `worktree.base`에 설정한다. 원격 기본 브랜치가 없으면 확인한 로컬 기본 브랜치를 사용한다. 기존에 지정한 유효한 값은 유지한다. Git 저장소나 첫 커밋이 없으면 로컬 설정을 계속하고, 새 설정에는 `worktree.enabled: false`를 기본값으로 쓴다. 나중에 저장소와 기준 커밋을 준비하면 worktree를 켤 수 있다.
- 로컬 설치 중 GitHub 저장소를 만들거나 로그인할 필요는 없다. 사용자가 원격 연결이나 PR을 요청했을 때 `gh`, 로그인, 원격 저장소를 확인한다. `origin`이 Gitea면 `gh` 없이 `node .specify/extensions/vibe/tools/gh.cjs auth status`로 확인한다.

## 4-0. 워커 · 새 세션

아래 `workers` 값은 `vibe.config.local.json`에 저장한다.

- Codex 설정에서는 `node "P/extension/scripts/detect.cjs" --json --host codex`를 사용한다. Unity로 감지되면 첫 설정과 재설정 모두 호스트 질문 도구로 아래 질문을 한 번 묻는다. 질문 도구가 없으면 채팅으로 묻고 답을 기다린다.

  **열어둔 Unity 프로젝트에서 기능마다 별도 Codex 워커를 실행할까요?**

  - **켜기 — 열린 Unity에서 기능별 워커**: `workers.enabled: true`, `workers.mode: "shared-unity"`를 저장한다. 각 기능에 별도 워커를 열고 같은 Unity 프로젝트에서 한 워커씩 수정한다.
  - **끄기 — 현재 대화에서 작업**: `workers.enabled: false`를 저장한다. 기존 모드는 보존한다. 처음 설정이라 저장된 모드가 없으면 `"shared-unity"`를 저장해 나중에 사용 여부만 바꿀 수 있게 한다.
  - 기존에 `worktree` 모드가 켜져 있으면 **현재 설정 유지 — 기능마다 별도 worktree**를 함께 보여 준다. 선택하면 저장된 설정을 유지한다.

  저장된 선택이 없으면 «켜기»를 첫 번째 추천 선택지로 둔다. 저장된 선택이 있으면 해당 선택지를 첫 번째에 놓고 «현재 설정»이라고 표시한다. 사용자가 질문을 건너뛰면 저장된 값을 유지한다. 저장된 선택이 없으면 워커는 꺼진 상태로 둔다. 사용 여부와 모드만 갱신한다.

- 공유 Unity 모드는 Git이나 worktree 없이 설정할 수 있다. 켜기를 선택하면 `codex --version`과 `hc ls --json`으로 실행 환경을 확인한다. Herdr를 사용할 수 없어도 사용자가 선택한 설정은 저장하고, 워커를 당장 시작할 수 없는 이유를 알린다.
- Unity 이외 프로젝트는 기본값이 꺼져 있다. 워커를 쓰려면 유효한 기준 커밋과 `worktree.enabled: true`가 필요하다. «기능마다 별도 worktree»를 선택하면 `workers.enabled: true`, `workers.mode: "worktree"`를 저장한다.
- Unity 이외의 Git 프로젝트에서 `hc ls --json`이 안 되면 «기능마다 새 세션에서 진행할까요?»
  - `네 — 기능마다 새 세션 (추천)` → `workers.enabled: true`, `workers.mode: "session"`. 앱에 새 세션을 여는 도구가 있으면 vibe 가 직접 열고, 없으면 붙여 넣을 인계 글을 준다.
  - `아니요 — 이 대화에서` → `workers.enabled: false`
- `workers.codexModel`을 생략하면 Codex CLI 기본 모델을 쓴다. 모델을 바꿀 때만 Codex에서 쓸 모델 ID를 받아 적고, `workers.model`의 Claude Code 모델은 유지한다.

## 5-1. 모델

기본값은 세 역할 모두 `inherit` 이다. 기존 설정의 호스트를 변경한다면 역할 모델과 `available` 도 Codex 기준으로 갱신한다. 사용자가 현재 세션에서 지정 가능한 모델 ID를 확인해 줬을 때만 `models.available` 과 해당 역할에 넣는다. 아래 예산 프리셋은 건너뛰고 (d)에서 설정을 확인한다.

## 6. 쓰기

- 라우팅 줄과 교정 규칙 표는 `AGENTS.md` 에만 쓴다.
- `.gitignore` 에 설치 스크립트가 만든 네 로컬 링크(`/.agents/skills/vibe-setup`, `/.agents/skills/vibe-doctor`, `/.agents/skills/vibe-feature`, `/.agents/skills/vibe-research`)도 각각 추가한다.

## 7. 검증

완료를 보고하기 전에 대상 폴더에서 다음을 확인한다.

- 0절의 vibe 스킬 4개가 연결되어 있고 각각의 `SKILL.md`를 읽을 수 있다.
- `.specify/`와 `.agents/skills/speckit-specify/SKILL.md`가 있으며, 2-1의 vibe 확장 스킬과 증명 훅 5개가 등록되어 있다.
- `vibe.config.json`과, 있으면 `vibe.config.local.json`을 JSON으로 읽을 수 있고 기존에 유지하기로 한 설정이 남아 있다.

이미 설정된 상태라면 기존 파일을 유지하면서 확인한다. 최종 안내에는 이번에 설정한 항목, 기존 설정을 재사용한 항목, 오류로 완료하지 못한 항목을 적는다. 설치나 등록이 막혔다면 완료로 표시하지 않는다.
