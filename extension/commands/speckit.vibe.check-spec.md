---
description: "spec 의 SC 가 읽히는지 확인"
---

# SC 형식 확인

`X` = `.specify/extensions/vibe` (이 확장이 설치된 곳).

1. 지금 기능 폴더 이름을 `.specify/feature.json` 의 `feature_directory` 에서 얻는다 (예: `specs/002-greeting` → `002-greeting`).
2. 실행: `node X/tools/parse-spec-sc.cjs --specs <기능 폴더 이름>`
3. 결과
   - exit 0 → SC 개수와 `[N/A]` 개수를 한 줄로 알리고 끝.
   - exit 1 (SC 없음) → spec.md 의 Success Criteria 를 `- **SC-001**: <잴 수 있는 문장>` 형식으로 고친 뒤 다시 실행.
4. 규칙
   - `[N/A: 이유]` 는 사람이 정한다. 스스로 붙이지 않는다 — 필요해 보이면 사용자에게 묻는다.
   - SC 문장이 «화면에 보인다» 류면 나중에 화면 캡처로 증명된다는 점만 알린다.
