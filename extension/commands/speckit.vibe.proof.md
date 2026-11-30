---
description: "SC 별 증명 판정과 보고서"
---

# 증명 판정

`X` = `.specify/extensions/vibe`. 기능 폴더 이름 `<F>` 는 `.specify/feature.json` 의 `feature_directory` 끝 부분.

1. 실행: `node X/tools/run-proof.cjs --specs <F>`
   - 서버 재시작(bootstrap 상태가 있으면) → `vibe.config.json` 의 `proof.prepare` 명령(테스트 JSON 리포트 등) → drive → 판정 을 순서대로 한다.
2. 결과
   - `JUDGE PASS` → 아래를 그대로 알린다.
   - `JUDGE FAIL` → **구현이 끝나지 않은 것**이다. 실패 줄마다 원인(drive 가 틀렸나, 구현이 틀렸나)을 가려 고치고 다시 1. 같은 실패 두 번이면 멈추고 사용자에게 알린다.
3. 숫자 · 결과를 추정으로 채우지 않는다. drive 의 screen check 에 상수 `ok: true` 를 넣지 않는다.

알릴 것:

```text
보고서: <run-proof 가 찍은 경로>/index.html
JUDGE PASS · SC n건 · N/A n건
SC 표 의미 검토 필요 — 근거가 SC 문장을 재는지 사람이 확인
```
