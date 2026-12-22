# 워커 (Herdr)

`workers.enabled`는 `node X/tools/workers.cjs`의 출력으로 확인한다. 공유 `vibe.config.json`에 개인 설정 `vibe.config.local.json`을 덮은 값이다. 이 도구가 없는 옛 확장이면 `SKILL.md`의 «그때만 읽는 파일» 안내를 따른다.

`workers.mode`가 `session`이면 이 파일 대신 `session.md`를 읽는다.

`workers.enabled`가 `true`인 Claude Code 또는 Codex 세션의 원본 Git 저장소에서 사용한다. Codex의 공유 Unity 모드는 Git 없이 현재 Unity 프로젝트에서 시작할 수 있다. `git rev-parse --path-format=absolute --git-dir --git-common-dir`의 두 경로가 다르면 linked worktree다. linked worktree에서는 다시 위임하지 않고, 워커로 받은 요청이면 전달받은 지점부터 기능 흐름을 이어 간다.

원본 저장소의 너는 **지휘자**다. 기능 worktree에서 같은 호스트의 Herdr 워커를 열고, 원래 대화에서 질문과 결과를 중계한다. 프로젝트 지침 파일에 워커 규칙이 있으면 그쪽이 우선한다.

## Codex에서 열린 Unity 프로젝트 공유하기

`vibe.config.local.json`에 `"workers": { "enabled": true, "mode": "shared-unity" }`를 둔다. `codex --version`과 `hc ls --json`으로 Herdr가 연결되어 있는지 확인한다. Git 저장소나 기준 커밋, 새 worktree는 필요 없다. 워커가 받은 기능은 다시 위임하지 않는다.

1. 현재 지휘 세션의 Herdr ID를 확인한다. 기능마다 프로젝트 루트에서 아래 명령을 한 번 실행한다. 동일 기능을 다시 요청하면 살아 있는 워커를 재사용한다. 번호와 터미널 ID는 JSON 응답에 있다.

   ```text
   node .specify/extensions/vibe/scripts/shared-worker.cjs launch --parent <지휘자-ID> --slug <기능-slug>
   ```

2. 각 워커의 Codex 입력창을 확인한 뒤 기능을 전달한다. 메시지에 기능 번호, 자신의 터미널 ID, spec 경로를 적고, **공유 Unity 모드로 launch는 이미 완료됐으며 새 worktree·브랜치를 만들지 않는다**고 명시한다. 모든 워커의 CWD는 열려 있는 같은 Unity 프로젝트다. 폴더 신뢰 및 도구 승인 화면은 사용자가 처리한다. `hc send` 뒤 요청이 입력창에만 남아 있으면 일반 프롬프트이고 아직 미제출 상태인지 확인한 뒤 Enter를 한 번 보낸다.
3. 워커는 읽기 전용 탐색을 병행할 수 있다. Spec Kit 활성 기능 전환, 파일 수정, Git 작업, 열린 Unity 씬 및 PlayMode 조작 전에 아래 명령으로 쓰기 차례를 얻는다. `acquired:false`면 해당 기능이 마칠 때까지 읽기만 한다. 지휘자는 먼저 실행할 기능을 정하고, 완료된 워커가 쓰기 권한을 반환하면 다음 워커가 다시 획득하도록 전달한다. 기능별 명세 승인 등 기존 관문은 원래 대화에서 받는다. 쓰기 차례는 워커가 지켜야 하는 운영 규칙이다. `acquire`는 파일시스템이나 Unity를 잠그지 않으므로 각 워커는 `acquired:true`를 확인한 뒤 수정한다.

   ```text
   node .specify/extensions/vibe/scripts/shared-worker.cjs acquire --number <NNN> --terminal <워커-ID>
   node .specify/extensions/vibe/scripts/shared-worker.cjs status
   ```

4. 쓰기 차례를 받은 워커만 `SPECIFY_FEATURE_DIRECTORY`를 자기 기능으로 설정한다. Spec Kit의 Git 브랜치 생성 hook은 이 모드에서 실행하지 않는다. Unity 검증은 같은 열린 에디터에서 하고, 완료하거나 작업을 그만둘 때 쓰기 차례를 반환한다. 워커가 종료된 경우 다음 획득 시 Herdr 상태를 확인해 그 워커의 차례를 회수한다.

   ```text
   node .specify/extensions/vibe/scripts/shared-worker.cjs release --number <NNN> --terminal <워커-ID>
   ```

이 모드에서 워커를 닫을 때 Unity 프로젝트와 씬은 그대로 둔다. 작업을 분리해 PR을 만들려면 기존 `worktree` 모드를 사용한다.

## Codex에서 띄우기 (worktree 모드)

1. 기능 작업 폴더를 만들기 전에 `codex --version`과 `hc ls --json`을 확인한다. `worktree.enabled`와 `worktree.base`가 가리키는 기준 커밋도 확인한다. 새 worktree를 만들 때는 그 커밋에 프로젝트의 `vibe.config.json`, Spec Kit 설정, Codex용 `speckit-*` 스킬이 들어 있어야 한다. 조건이 충족되지 않으면 이유를 알리고, 현재 대화에서 일반 기능 흐름으로 진행 가능한지 확인한다.
2. 0-0에서 확정한 기능 번호, slug, 조사 경로를 사용한다. 새 기능이면 0 준비(`bootstrap.cjs next` → `launch`)를 한 번 실행하고 출력의 `worktree`를 사용한다. 기존 기능을 이어 가면 해당 기능 번호와 기존 worktree를 재사용한다. 준비 단계가 실패하면 워커 시작 전에 해결한다.
3. 원본의 vibe 스킬은 로컬 링크라서 새 worktree에 Git으로 복제되지 않는다. 확인한 배포본의 `install/codex.cjs`에 worktree 절대경로를 인수로 넘겨 링크 4개를 연결한다. worktree에서 `.agents/skills/vibe-feature/SKILL.md`, `.agents/skills/speckit-specify/SKILL.md`, `.specify/extensions/vibe/extension.yml`과 `vibe.config.json`을 읽을 수 있는지 확인한다. 조사 경로를 전달하기 전에는 worktree 안에서도 열리는지 확인한다.
4. `hc ls --json --label "vibe-worktree=<worktree>"`로 같은 작업 폴더의 살아 있는 워커를 확인한다. 이미 있으면 출력에서 해당 워커의 터미널 ID와 직전 진행 상태를 확인해 이어 간다. 없으면 지휘자의 Herdr 터미널 ID를 parent로 정한다. 현재 Herdr 터미널에서 실행하면 HC_TERMINAL_ID를 확인하고, 외부 셸에서는 현재 지휘 세션과 일치하는 ID를 hc ls 및 hc get으로 확인한다. 종료됐거나 다른 세션의 ID를 상속받은 경우에는 사용하지 않는다. 아래 명령으로 시작한다. 응답의 `parent`가 지휘자 ID와 일치하는지 확인한 뒤 워커의 터미널 ID(`tN`)를 기록한다.

   macOS · Linux

   ```bash
   hc run --json --bg --parent "$parent" --cwd "$worktree" --label "vibe-worktree=$worktree" -- codex
   ```

   Windows PowerShell

   ```powershell
   hc run --json --bg --parent $parent --cwd $worktree --label "vibe-worktree=$worktree" -- cmd.exe /d /c codex
   ```

   Windows 명령은 PATH의 `codex.cmd`도 실행할 수 있다. `workers.codexModel`에 유효한 Codex 모델 ID가 있으면 끝에 `--model <모델 ID>`를 인수로 추가한다. Windows에서는 영문, 숫자, 마침표, 밑줄, 하이픈으로 된 모델 ID만 `cmd.exe`에 넘긴다. 생략하거나 `inherit`이면 모델 인수를 붙이지 않는다.
5. `hc read <t>`로 Codex 입력창이 준비된 것을 확인한다. 로그인, 작업 폴더 신뢰 또는 도구 승인 화면이면 사용자에게 알려 직접 처리하도록 한다. 일반 입력창이 보이면 아래 양식에서 첫 줄을 `$vibe-sdd-proof:vibe-feature로 진행. 너는 워커다.`로 써서 전체 메시지를 `hc send <t> <메시지>`의 텍스트 인수 하나로 전달한다. 현재 워커에 요청이 전달됐는지 먼저 확인한 뒤 재시도한다.

## Claude Code에서 띄우기

1. `SKILL.md` 0-0 사전 확인은 지휘자가 한다. 워커를 띄운 뒤에는 되돌리기 번거롭다.
2. `0 준비` 를 그대로 돌린다 (`bootstrap.cjs next` → `launch`). worktree · 의존성(`worktree.setup`) · DB · 서버가 여기서 준비된다. `worktree.enabled` 가 `false` 면 프로젝트 지침이 정한 방법으로 worktree 를 먼저 만들고 의존성까지 설치한다. 그 방법이 없으면 사용자에게 묻는다. 같은 브랜치를 두 worktree 에 열지 않는다.
3. 그 worktree 에서 워커를 띄운다. `<모델>` 은 `workers.model` (기본 `sonnet`). 워커 본체는 지휘와 요약만 하고, 판단은 역할별 모델(`models`)이 따로 맡는다.

   ```text
   hc run --bg --name vibe-NNN --cwd <worktree> claude --model <모델>
   ```

   지휘자에게 `CLAUDE_CONFIG_DIR` 이 있으면 워커도 같은 설정 폴더로 띄운다 (다르면 플러그인이 안 보인다). `claude --model <모델>` 자리를 바꾼다.
   - Windows: `powershell -NoProfile -Command "$env:CLAUDE_CONFIG_DIR='<폴더>'; claude --model <모델>"`
   - macOS · Linux: `env CLAUDE_CONFIG_DIR=<폴더> claude --model <모델>`
4. `hc read` 로 입력창이 뜬 것을 확인하고 `hc send` 로 아래를 보낸다.

## 워커가 받는 것

```text
vibe-feature 로 진행. 너는 워커다.
요청: <사용자 원문 그대로>
기능 NNN-<slug> · 0-0 결과: <새 기능 | 기존 NNN 확장> · 리서치: <경로 | 없음>
준비: <launch 완료 — 0-0 과 0 준비는 건너뛴다 | worktree 만 있음 — launch --number NNN --slug <slug> 부터>
읽을 것: .specify/memory/constitution.md · <가까운 이전 spec, 있으면>
이 worktree 밖 파일은 고치지 않는다. 관문 · 질문은 여기서 멈추고 기다린다.
```

Codex 워커는 질문, 승인 요청, 증명 보고서와 실제 파일 경로를 대화 본문에 출력한다. 지휘자는 이 내용을 사용자에게 전달하고, 답변이 오면 같은 터미널에 보낸다. 보고서 이후의 커밋, 푸시, PR, 머지도 기존 사용자 승인 절차를 따른다.

## 지켜보기

- 보낸 뒤에는 늘 `hc wait <t> --timeout 3000` 을 **백그라운드로** 건다. 기본 대기는 짧다. 워커가 그냥 쉬면 알림이 없어, 걸지 않으면 끝난 것을 모른다.
- 멈추면 `hc read <t>`. `blocked` 는 선택 창이고, `done` 도 본문에 질문을 적고 답을 기다리는 것일 수 있다. 입력창에 보이는 흐린 글은 추천 답이지 사용자가 쓴 글이 아니다.
- 관문 · 질문은 핵심만 요약해 사용자에게 묻고, 답을 `hc send` 로 전한다. **지휘자가 대신 승인하지 않는다.**
- Claude Code에서 보내기 전에 입력창이 `Message @…`이면 하위 에이전트를 보고 있는 것이다. `hc keys`로 `main`으로 돌아온 뒤 보낸다. Codex에서는 일반 입력창에만 보내고, 권한 승인이나 로그인 창에 `hc send --force`로 답하지 않는다.
- 워커가 종료됐으면 마지막 출력과 worktree를 확인한다. 이미 만든 worktree와 진행 파일을 유지하고 이어서 진행한다. 사용자가 확인한 단계와 완료된 단계를 다시 실행하지 않는다.
- 워커는 기본으로 지휘자 터미널이 끝나면 같이 끝난다. 더 오래 두려면 띄울 때 `--outlive-parent`.

## 정리

PR 이 머지된 뒤에만: `bootstrap.cjs cleanup --number NNN` → `hc kill <t>` → `git worktree remove <worktree>`. 머지 전에는 지우지 않는다. 커밋 안 된 변경이 남아 있으면 지우지 말고 알린다.
