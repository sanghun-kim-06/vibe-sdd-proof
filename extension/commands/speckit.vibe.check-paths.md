---
description: "기능 문서에 박힌 절대경로 찾기"
---

# 절대경로 확인

`X` = `.specify/extensions/vibe`. 기능 폴더 이름 `<F>` 는 `.specify/feature.json` 의 `feature_directory` 끝 부분.

1. 실행: `node X/tools/check-paths.cjs --specs <F>`
2. 결과
   - `PATHS OK` → 한 줄 알리고 끝.
   - `PATHS FAIL` → 줄마다 나온 «→ 바꿀 경로» 로 문서를 고치고 다시 1. vibe 도구는 `.specify/extensions/vibe/…`, 판정은 `/speckit.vibe.proof`, 나머지는 프로젝트 기준 상대경로.
3. 왜: 문서에 내 PC · 하네스의 절대경로를 쓰면 다른 PC 나 플러그인 업데이트 뒤 그 명령이 깨지고 task 가 조용히 건너뛰어진다.
