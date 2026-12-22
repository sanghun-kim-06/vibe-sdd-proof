# 출시 (ship)

`vibe-feature` 7 ship 에서 읽는다. `X` · `P` · 역할은 `SKILL.md` 와 같다.

runner 에게 이 순서 그대로. 앞이 실패하면 멈추고 너에게 돌아온다.

`G` = `node X/tools/gh.cjs`. 인자는 `gh` 와 같고, `origin` 이 GitHub 이면 `gh`, Gitea 면 Gitea 로 보낸다. `gh` 를 직접 부르지 않는다. Gitea 에서 «지원하지 않는다» 가 나오면 다른 명령으로 돌려 하지 말고 그대로 알린다.

사용자가 PR을 요청했을 때 `G auth status`와 `git remote get-url origin`을 확인한다. 준비되지 않았으면 PR에 필요한 설정을 안내하고 원격 게시 단계에서 기다린다.

1. `specs/INDEX.md` 갱신 — 6 보고에서 judge 가 준 한 줄로 `NNN-<slug>: <한 줄 요약>`. 같은 NNN 줄이 있으면 고치고, 없으면 번호 순 자리에 넣는다. 파일이 없으면 `# 기능 목차` 한 줄 + 빈 줄 뒤에 쓴다.
2. `node X/tools/ship-check.cjs` — `SHIP FAIL` 이면 push · PR 하지 않는다.
   - «vibe 확장 파일을 바꿨다» → 확장은 main 에서만. 이 브랜치의 확장 파일을 main 쪽으로 되돌린다 (출시 검사에 나온 경로를 확인하고 base 버전으로 맞춘다. 호스트별 확장 스킬 경로는 호스트 파일 «출시»).
   - «합치면 충돌» → builder 에 `git merge <base>` 와 충돌 풀기를 맡긴다. vibe 확장 파일은 base 쪽으로. 풀고 나면 증명(`/speckit.vibe.proof`)을 다시 돌린다.
   - «검사를 약하게 만들 수 있는 변경» (린트 · 타입 · 테스트 · CI 설정 변경, eslint-disable · @ts-ignore · noqa · .skip · .only 추가) → 검사 규칙은 **개발자가 관리하는 영역**이다. 사용자에게 무엇이 바뀌었는지 그대로 보여 주고 묻는다:
     - «되돌리고 다른 방법으로 (추천)» → builder 에 «검사를 끄지 말고 코드를 고쳐라» 로 다시 맡긴다.
     - «개발자 확인 받을게 — 그대로 PR» → `ship-check.cjs --allow-check-changes` 로 다시. PR 본문에 «## 검사 설정 변경 — 개발자 리뷰 필요» 절로 목록을 그대로 적고, `G pr edit --add-label needs-dev-review` (라벨이 없으면 건너뜀).
     - 교정(correct)으로 사용자가 승인해 만든 검사 · 규칙이면 묻지 않고 두 번째 길 — 본문 절 제목은 «## 규칙 추가 (교정) — 개발자 리뷰 필요».
   - «채점 기준이 바뀌었다» (검사 설정 · 스펙 · 기존 테스트의 기대값) → `SKILL.md` «채점 기준 잠그기» 대로 전후를 보이고 묻는다. `--allow-check-changes` 로는 지나가지 못한다. `SHIP OK` 에 «승인된 채점 기준 변경» 이 나오면 `## 확인해 주실 것` 에 «채점 기준이 바뀌어 개발자 확인이 필요합니다.» 와 항목마다 전, 후, 이유를 적고 `G pr edit --add-label needs-dev-review` (라벨이 없으면 건너뜀).
   - 다시 2. 같은 실패 2회면 사용자에게.
3. 커밋 (메시지는 Conventional Commits, 끝에 프로젝트의 공동 작성자 줄 규칙이 있으면 따름)
4. `git push -u origin <브랜치>`
5. `G pr create --base <base> --head <브랜치> --title "<feat(NNN): 한 줄>" --body-file <임시 파일>` — 본문은 파일로 쓰고 넘긴다 (셸 문자열 금지).
   - **형식**: 프로젝트에 `.github/pull_request_template.md` 가 있으면 그 칸 그대로. 없으면 플러그인 `P/templates/pull_request_template.md` (기본 형식). 맨 위 `## What changed`, 다음 `## 확인해 주실 것`, 그 아래 `<details><summary>증명 · 기술 정보</summary>` 안에 `## 증명` 과 `## SC`. 기계가 읽는 `## 증명` 의 `JUDGE PASS` 줄은 details 안에 두고 제목 · 줄 모양을 바꾸지 않는다.
   - `## What changed`: 존댓말 3~6줄. 첫 줄은 사용자가 화면에서 하게 되는 일 한 문장 요약, 나머지는 현장에서 바뀌는 것. 과정(어떻게 만들었나)은 적지 않는다.
   - `## 확인해 주실 것`: 머지 전에 사람이 볼 것만 (화면 확인 · 되돌리기 어려운 것 · 다른 spec 을 고친 것 · 아래 «검사 설정 변경»). 없으면 «없습니다.»
   - `## 증명`: `JUDGE PASS, SC n건, N/A n건, 의미 검토 <문제 없음 | …>` 한 줄과 공통 검사 한 줄 (`공통 검사: ✅ lint, ✅ test` / base 에서도 실패하던 것은 따로). SC 표와 화면 캡처는 «증명 보고서» 댓글에 있다고 한 줄.
   - `## SC`: SC 마다 원문 한 줄, 바로 아래에 `쉽게: …` 긍정문 한 줄 («…하는 경우 0건» 같은 이중 부정은 풀이에서 피한다).
   - 질문 · 관문 개수 같은 과정 기록은 적지 않는다. 위 2번의 «검사 설정 변경» · «규칙 추가 (교정)» 절은 목록을 `<details>` 안(`## SC` 아래)에 두고, `확인해 주실 것` 에는 «검사 설정이 바뀌어 개발자 확인이 필요합니다.» 한 줄만 적는다.
   - 문체는 `SKILL.md` «사람에게 보이는 글 문체» 를 지킨다 (PR 본문 · 완료 보고 · 증명 보고서 댓글 머리말 공통).
6. `node X/tools/publish-report.cjs --specs <NNN-dir>` — 가장 최근 증명 보고서를 PR 댓글로 (쉬운 말 요약, SC 표, 캡처). 댓글 표식 `head=` 는 **증명한 커밋**(run-proof 가 `seal.json` 에 남긴 것)이다. 증명 뒤 `specs/INDEX.md` 밖 파일이 바뀌었으면 댓글을 거부하고 «증명을 다시 돌려라» 를 알린다 — 그러면 `/speckit.vibe.proof` 부터 다시 돌리고 올린다. 코드를 고치고 커밋한 뒤에는 항상 증명을 다시 돌린다. 캡처는 같은 저장소의 `vibe-proof` 브랜치에 올라간다 (코드 브랜치 · main 과 섞이지 않음). 폰으로 PR 을 열어도 보인다. 증명을 다시 돌렸으면 다시 올린다.
7. `G pr view --json url,mergeable` — `CONFLICTING` 이면 2 로 (그 사이 base 가 움직였다).
8. `node X/tools/ci-status.cjs` — PR 의 CI 를 기다려 요약 (최종 기준은 CI). exit 3(CI 없음)이면 «CI 없음 — 로컬 공통 검사만 통과» 로 알리고 끝. exit 2(읽지 못함)면 통과로 알리지 말고 «CI 결과를 확인하지 못함» 과 출력된 이유를 알린다. exit 1(실패)이면 실패 링크를 보고, 이번 브랜치 때문이면 builder 가 고친 뒤 증명 · 4 부터 다시. base 에서도 깨지는 실패면 고치지 않고 알린다. 기다리는 동안 다른 일을 하지 않는다 (사용자에게 «CI 기다리는 중» 한 줄).
9. 사용자에게: PR 링크 · «증명 보고서» 댓글 링크 · CI 결과 한 줄.
