# Unity 성공 기준 보고서

프로젝트 루트에서 Codex의 `$vibe-sdd-proof:vibe-setup`으로 확장을 갱신한다. `ProjectSettings/ProjectVersion.txt`가 있으면 새 drive에는 Unity 증명 수집기가 자동으로 연결된다. 기존 drive가 Playwright용이면 현재 레시피를 보존한 상태에서 drive 본문을 `collectUnityEvidence({ featureId, specs, title })` 호출로 바꾼다. 또는 사용자 정의가 없는 drive를 같은 이름으로 다시 만들 때만 scaffold의 `--force`를 쓴다.

## 실행 한 번의 증거 모으기

실행마다 고유한 ID를 고른다. 예를 들어 `unity-001`의 기본 입력 폴더는 Unity 프로젝트 기준 `verify-out/unity-001/unity`다. `evidenceDir`을 바꿨다면 그 폴더가 `verify-out`을 대신한다. 별도 경로가 필요하면 `unity.evidenceDir`에 `{evidenceDir}`, `{runId}`, `{featureId}`를 사용할 수 있다. Unity WebGL에서 Playwright drive를 만들려면 `unity.enabled`를 `false`로 설정한다.

- **테스트** — 기존 EditMode 또는 PlayMode 테스트의 이름에 `SC_001`을 넣거나 테스트 메서드 또는 클래스에 `[Category("SC-001")]`을 붙인다. NUnit XML에서 상위 테스트 묶음에 기록된 Category도 하위 테스트 케이스에 적용된다. Unity Test Runner 또는 `-runTests -testResults <입력 폴더의 파일.xml>`로 NUnit 3 XML을 저장한다. 두 모드 결과를 함께 쓸 때는 각각 `editmode.xml`, `playmode.xml`처럼 저장한다. `proof.prepare`에 Unity 테스트 명령을 연결할 때는 명령의 결과 경로에도 같은 `{runId}`를 쓴다.
- **게임 화면** — 각 상태를 보여주는 PNG를 입력 폴더에 `SC-002-paused.png`처럼 저장한다. 하나의 기준에 PNG를 여러 장 넣을 수 있다. 렌더링되는 PlayMode 테스트에서는 아래 캡처 예시도 쓸 수 있다.

프로젝트 루트에서 다음을 실행한다. Spec Kit의 증거 hook은 기능 drive를 이미 만들었으므로, 직접 확인할 때만 첫 줄을 실행한다.

```powershell
node .specify/extensions/vibe/tools/drive-scaffold.cjs --id pause-menu --specs 001-pause-menu
node .specify/extensions/vibe/tools/run-proof.cjs --specs 001-pause-menu --run-id unity-001
```

`verify-out/unity-001/pause-menu/index.html`에서 기준별 테스트 상태와 캡처를 볼 수 있다. 테스트로 증명하는 기준에는 해당 기준의 통과한 NUnit 테스트가 필요하다. 필요한 테스트나 캡처가 빠지거나 해당 테스트가 실패·스킵됐으면 실패로 표시된다. 브라우저에서 보고서를 열 때 PNG도 같은 보고서 폴더에 둔다.

## PlayMode 테스트에서 화면 저장하기

배포본의 `VibeUnityCapture.cs`를 대상 프로젝트의 기존 PlayMode 테스트 어셈블리 폴더에 복사한다. 테스트에서 검증할 게임 상태에 도달한 뒤 호출한다.

```csharp
yield return Vibe.UnityEvidence.VibeUnityCapture.Capture(
    "verify-out/unity-001/unity", "SC-002", "paused");
```

Unity Editor의 PlayMode Test Runner에서 실행하고 Game 뷰가 활성 상태인지 확인한다. 이 도우미는 프레임 렌더가 끝난 화면을 읽으므로 Editor의 `-batchmode`에서는 별도 캡처 방식으로 만든 PNG를 수집 폴더에 전달한다. 배치 실행에서 생성한 NUnit XML은 같은 보고서에서 사용할 수 있다.
