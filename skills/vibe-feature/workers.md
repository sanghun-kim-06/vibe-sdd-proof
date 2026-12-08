# 워커 (Herdr)

`vibe.config.json` 의 `workers.enabled` 가 `true` 이고, 지금 폴더가 **원본 저장소**일 때만 읽는다. linked worktree 안이면(`git rev-parse --git-dir` 과 `--git-common-dir` 이 다르면) 너는 워커다. 이 파일을 쓰지 않고 아래 «워커가 받는 것» 대로 기능 흐름을 돈다.

원본 저장소의 너는 **지휘자**다. 기능마다 worktree 하나와 워커(Herdr 터미널에서 도는 Claude Code) 하나를 띄워 맡기고, 여기서는 코드를 고치지 않는다. 프로젝트 지침 파일에 워커 규칙이 있으면 그쪽이 우선한다.

## 1. 띄우기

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

## 2. 워커가 받는 것

```text
vibe-feature 로 진행. 너는 워커다.
요청: <사용자 원문 그대로>
기능 NNN-<slug> · 0-0 결과: <새 기능 | 기존 NNN 확장> · 리서치: <경로 | 없음>
준비: <launch 완료 — 0-0 과 0 준비는 건너뛴다 | worktree 만 있음 — launch --number NNN --slug <slug> 부터>
읽을 것: .specify/memory/constitution.md · <가까운 이전 spec, 있으면>
이 worktree 밖 파일은 고치지 않는다. 관문 · 질문은 여기서 멈추고 기다린다.
```

## 3. 지켜보기

- 보낸 뒤에는 늘 `hc wait <t> --timeout 3000` 을 **백그라운드로** 건다. 기본 대기는 짧다. 워커가 그냥 쉬면 알림이 없어, 걸지 않으면 끝난 것을 모른다.
- 멈추면 `hc read <t>`. `blocked` 는 선택 창이고, `done` 도 본문에 질문을 적고 답을 기다리는 것일 수 있다. 입력창에 보이는 흐린 글은 추천 답이지 사용자가 쓴 글이 아니다.
- 관문 · 질문은 핵심만 요약해 사용자에게 묻고, 답을 `hc send` 로 전한다. **지휘자가 대신 승인하지 않는다.**
- 보내기 전에 입력창이 `Message @…` 이면 하위 에이전트를 보고 있는 것이다. `hc keys` 로 `main` 으로 돌린 뒤 보낸다.
- 워커는 기본으로 지휘자 터미널이 끝나면 같이 끝난다. 더 오래 두려면 띄울 때 `--outlive-parent`.

## 4. 정리

PR 이 머지된 뒤에만: `bootstrap.cjs cleanup --number NNN` → `hc kill <t>` → `git worktree remove <worktree>`. 머지 전에는 지우지 않는다. 커밋 안 된 변경이 남아 있으면 지우지 말고 알린다.
