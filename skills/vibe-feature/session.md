# 기능마다 새 세션 (Herdr 없이)

`workers.enabled`가 `true`이고 `workers.mode`가 `session`일 때 읽는다. 이 대화는 0-0까지 하고 인계 글을 만든다. 새 세션은 앱이 도구를 주면 직접 열고, 없으면 사용자가 연다.

## 넘기지 않는 때

아래 중 하나면 새 세션을 권하지 않고 이 대화에서 계속한다. 첫째 경우에는 `[vibe] 새 대화라 여기서 바로 진행 — 다음 기능은 새 세션으로 안내` 한 줄을 남긴다.

- 이 대화에서 아직 다른 일을 하지 않았다. 이미 새 세션이다. 인사는 일로 치지 않고, 코드 설명이나 수정, 다른 기능은 일로 친다.
- 요청이 아래 인계 글이다.
- 사용자가 여기서 하자고 했다.
- 작은 수정이거나, 기존 기능의 worktree에서 이어 가는 일이다.

## 넘기기

1. 번호를 잡거나 `launch` 하지 않는다. 준비는 새 세션이 한다. 여기서 만들면 앱이 만든 worktree와 겹친다.
2. 아래 인계 글을 만든다.
3. **새 세션을 여는 도구가 있으면 직접 연다.** 인계 글 전체를 첫 지시로 넣고 제목은 기능 이름으로 한다. 이 대화를 물려받지 않는 새 맥락과 worktree를 고른다. 값의 이름이 아래와 다르면 도구 설명을 따른다. 열었으면 세션 이름과 «질문과 승인은 그 창에서» 를 한 줄로 알리고 4를 건너뛴다. 같은 기능으로 두 번 열지 않는다.
   - Claude 데스크톱: `mcp__ccd_session__start_session`에 `context: fresh`, `use_worktree: true`. 도구 목록에 이름만 보이면 ToolSearch로 설명을 먼저 불러온다. 이 설정을 켠 사람이 기능을 요청한 것이므로 열지 다시 묻지 않는다.
   - ChatGPT 데스크톱의 Codex: `codex_app`의 `list_projects`로 이 프로젝트의 `projectId`를 찾고, `create_thread`의 `target`을 `{ type: "project", projectId, environment: { type: "worktree" } }`로 준다. `startingState`는 생략한다(기본 브랜치). 이 도구는 사용자가 분명히 요청했을 때만 쓰게 되어 있으므로 «새 채팅을 열어 넘길까요?»를 한 번 묻고 승인받은 뒤 연다. `fork_thread`는 이 대화를 물려받으므로 쓰지 않는다.
4. 도구가 없거나 실패하면 인계 글을 코드 블록 하나로 주고, 현재 앱에서 여는 방법을 한 줄로 알린다. 화면이 다르면 사용자에게 보이는 것을 묻고, 버튼을 추측하지 않는다.
   - Claude 데스크톱: Code 탭에서 같은 프로젝트로 새 세션을 열고 **Worktree**를 켠다.
   - ChatGPT 데스크톱의 Codex: 같은 프로젝트로 새 채팅을 열고 입력창 아래에서 **Worktree**를 고른다. 시작 브랜치는 `worktree.base`에 해당하는 브랜치다.
   - 터미널: 새 창을 열어 프로젝트 폴더에서 `claude` 또는 `codex`를 실행한다.
5. 이 대화에서는 그 기능을 더 진행하지 않는다. 질문과 승인을 대신 답하지 않는다. 사용자가 이 대화를 PM으로 쓰겠다고 하면 `relay.md`대로 전한다. 결과는 새 세션이 사용자에게 직접 보고한다.

인계 글이다. Codex는 첫 줄을 `$vibe-sdd-proof:vibe-feature로 진행.`으로 쓰고, 둘째 줄에 `스킬이 안 보이면 <P의 절대경로>/skills/vibe-feature/SKILL.md 를 읽고 진행`을 더한다. Codex용 vibe 스킬은 로컬 링크라 새 worktree에 없다.

```text
vibe-feature 로 진행. 다른 대화에서 넘겨받은 새 세션이다.
요청: <사용자 원문 그대로>
0-0 결과: <새 기능 | 기존 NNN 확장> · 리서치: <경로 | 없음>
0-0 은 건너뛰고 0 준비부터. 질문과 관문은 이 창에서 사용자에게 직접 묻는다. [PM 전달]로 온 답은 relay.md 대로 확인한다.
```

## 새 세션의 0 준비

`git rev-parse --path-format=absolute --git-dir --git-common-dir`의 두 경로가 다르면 앱이 만든 worktree 안이다. `next`로 번호를 잡고 `launch --number NNN --slug <slug> --here`를 실행한다. 이 폴더에 기능 브랜치를 만들고 의존성, DB, 서버를 준비한다. 두 경로가 같으면 평소처럼 `launch` 한다.

`--here`가 멈추면 오류에 적힌 이유(커밋 안 한 변경, 원격 base에 없는 커밋, 이미 다른 기능이 쓰는 폴더)를 사용자에게 알린다. 변경이나 커밋을 대신 지우지 않는다.

Codex는 `launch` 뒤 `node "P/install/codex.cjs" <worktree 절대경로>`로 vibe 스킬 링크를 연결한다.

머지 뒤에는 `bootstrap.cjs cleanup`까지만 한다. 앱이 만든 worktree는 앱에서 세션을 보관하거나 지워 정리하도록 안내한다.
