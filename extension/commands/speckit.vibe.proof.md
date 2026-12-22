---
description: "SC 별 증명 판정과 보고서"
---

# 증명 판정

`X` = `.specify/extensions/vibe`. 기능 폴더 이름 `<F>` 는 `.specify/feature.json` 의 `feature_directory` 끝 부분.

1. 실행: `node X/tools/run-proof.cjs --specs <F>`
   - Unity 입력 폴더에 XML·PNG를 이미 모았으면 해당 폴더의 실행 ID를 `--run-id <runId>`로 넘긴다. Unity 테스트가 `proof.prepare`에서 XML을 만든다면 결과 경로에 같은 `{runId}`를 사용한다.
   - 서버 재시작(bootstrap 상태가 있으면) → `vibe.config.json` 의 `proof.prepare` 명령(테스트 JSON 리포트 등) → **공통 검사**(`checks` — 린트 · 타입 · 전체 테스트, 개발자가 관리하는 명령) → drive → 판정 을 순서대로 한다.
   - 공통 검사는 base 에서도 실패하던 것은 «기존 실패» 로 표시만 하고, **새 실패**만 FAIL 로 친다. 새 실패면 코드를 고친다 — 검사 설정 · `eslint-disable` · `.skip` 으로 끄지 않는다.
2. 결과
   - `JUDGE PASS` → 아래를 그대로 알린다.
   - `JUDGE FAIL` → **구현이 끝나지 않은 것**이다. 실패 줄마다 원인(drive 가 틀렸나, 구현이 틀렸나)을 가려 고치고 다시 1. 같은 실패 두 번이면 멈추고 사용자에게 알린다.
   - «채점 기준이 바뀌었다» · «승인 기록이 없다» 로 `JUDGE FAIL` → 코드 문제가 아니다. 바꾼 것을 되돌리거나 사용자에게 전후를 보이고 승인받는다. 승인 없이 `lock.cjs approve` 를 부르지 않는다.
3. 숫자 · 결과를 추정으로 채우지 않는다. Unity 화면은 파일과 SC의 연결을 판정하고, 이미지가 명세의 상태를 보여 주는지는 사람이 검토한다. 자동으로 확인할 수 있는 게임 상태는 PlayMode 테스트에도 단언문을 작성한다.

알릴 것:

```text
보고서: <run-proof 가 찍은 경로>/index.html
JUDGE PASS · SC n건 · N/A n건
SC 표 의미 검토 필요 — 근거가 SC 문장을 재는지 사람이 확인
```
