---
description: "SC 증명 drive 뼈대와 tasks 증거 블록"
---

# 증명 뼈대

`X` = `.specify/extensions/vibe`. 기능 폴더 이름 `<F>` 는 `.specify/feature.json` 의 `feature_directory` 끝 부분, 기능 id `<id>` 는 `<F>` 에서 앞 번호를 뺀 것 (예: `002-greeting` → `greeting`).

1. `node X/tools/resolve-auto-proof.cjs --specs <F>` 가 빈 배열이면:
   `node X/tools/drive-scaffold.cjs --id <id> --specs <F>`
   (이미 있으면 건너뛴다. spec 에 SC 가 늘었으면 drive 에 빠진 SC 의 TODO check 를 손으로 더한다.)
2. tasks.md 마지막 phase 에 아래 «증거 블록» 이 없으면 새 phase 로 덧붙인다. 이미 있으면 그대로.

Unity drive에 `collectUnityEvidence`가 있으면 아래 블록의 첫 작업에서 PlayMode 게임 화면을 `SC-001-title.png` 형식으로 저장하고, NUnit 테스트 이름에 `SC_001` 또는 `Category("SC-001")`을 붙여 XML로 내보낸다. 같은 실행의 파일을 `<evidenceDir>/<runId>/unity`에 모으고 `run-proof --run-id <runId>`로 판정한다. 캡처와 테스트가 모두 있으면 두 근거를 수집한다.

```markdown
## Phase N: 증거 (vibe)

- [ ] TXXX drive TODO 채우기 — `verify/drives/drive-<id>.cjs` (경로는 vibe.config.json drivesDir). SC 마다:
  - 화면에 보이는 것 → screen: 화면 동선 → `ev.shot` 파일을 `shots` 에, `ok` 는 화면에서 읽은 값
  - 화면 밖 값 → test: 테스트 이름에 SC id (`SC-002 …`, 파이썬 `test_SC002_…`), check 에 `testName`
  - `na` 는 spec 에 `[N/A: …]` 가 있는 SC 만
- [ ] TXXX 판정 — `/speckit.vibe.proof` (implement 끝에 자동으로 돈다)
```

3. plan.md 에 «SC 증명 수단» 표(SC / screen·test·na / 어떻게)가 없으면 알린다 — 고치지는 않는다.
4. 마지막에 `node X/tools/check-paths.cjs --specs <F>` — `PATHS FAIL` 이면 나온 «→ 바꿀 경로» 로 tasks · plan · quickstart 를 고치고 다시. 증거 phase 의 명령도 `.specify/extensions/vibe/…` 또는 `/speckit.vibe.proof` 로만 쓴다.
