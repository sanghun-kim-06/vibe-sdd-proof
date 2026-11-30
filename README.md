# vibe-sdd-proof

말로 기능을 요청하면 SDD(spec → plan → tasks → implement)를 끝까지 돌리고,
spec 의 성공 기준(SC)마다 자동 테스트로 증명한 **보고서 한 장**을 내놓는 하네스.
사람은 보고서만 보고 판단한다.

> 상태: 0.1 — 도구 동작 · self-test 통과. 새 프로젝트에서 `/vibe-setup` 부터 끝까지 도는 시험은 아직.
>
> 필요: git · gh · node ≥ 18 · uv(Spec Kit). 화면 증명은 프로젝트에 playwright.

## 설치

Claude Code:

```text
/plugin marketplace add sanghun-kim-06/vibe-sdd-proof
/plugin install vibe-sdd-proof
```

그다음 프로젝트에서 한 번:

```text
/vibe-setup
```

도구 확인 · Spec Kit 설치 · GitHub 레포 · 폴더 · 서버/DB 를 묻고 `vibe.config.json` 을 쓴다.
막히면 `/vibe-doctor`.

## 쓰는 법

«이런 기능 만들어줘» 라고 말하면 `vibe-feature` 가:

1. 기능 전용 worktree · DB · 포트를 잡고
2. Spec Kit: specify → clarify(질문 있을 때만 멈춤) → plan → tasks → analyze → implement
3. spec 의 SC 마다 증명 — `screen`(캡처) / `test`(vitest·pytest) / `na`(spec 에 미리 표시한 것만)
4. 판정: SC 빠짐 · 수단 불일치 · 근거 없음이면 실패
5. 보고서 `index.html` — 맨 위 SC 표, 아래 캡처
6. «됐다» → PR, «머지해» → 머지

## 사람이 판단하는 곳

Spec Kit 이 사람에게 맡긴 지점에서만 멈춘다. 나머지는 묻지 않고 진행.

| 지점 | 무엇을 |
|---|---|
| specify | `[NEEDS CLARIFICATION]` 질문 (최대 3) |
| clarify | 모호성 질문 (최대 5, 하나씩) |
| **spec 관문** | SC · 요구사항 · 에이전트가 정한 가정을 보고 승인 — **필수** |
| **plan 관문** | 파일 · 기술 선택 · SC 증명 수단을 보고 승인 — `gates.plan` (기본 켬) |
| analyze | 찾은 문제를 고칠지 |
| implement 전 | 체크리스트 미완 항목이 있으면 진행할지 |
| 보고서 | SC 표의 근거가 문장을 재는지 |

사용자에게 보이는 동작(문구 · 입력 처리 · 기준값)을 에이전트가 가정으로 정하지 않는다 — 질문으로 올린다.

## 역할별 모델

`vibe-feature` 는 오케스트레이터만 하고, 단계는 역할 에이전트에 맡긴다.

| 역할 | 에이전트 | 단계 | medium(기본) |
|---|---|---|---|
| judgment | `vibe-judge` | specify · clarify · plan · tasks · analyze · 의미 검토 | opus |
| build | `vibe-builder` | implement · 테스트 · drive 채우기 | sonnet |
| run | `vibe-runner` | bootstrap · scaffold · 테스트/증거 실행 · PR | haiku |

**Claude Code** — 예산 `large`(opus/opus/sonnet) · `medium`(opus/sonnet/haiku) · `small`(sonnet/haiku/haiku).
역할별 덮어쓰기는 `models.judgment|build|run` 에 `opus|sonnet|haiku|fable|inherit`.

**Cursor** — `/vibe-setup` 이 그 세션에서 쓸 수 있는 모델 slug 를 감지해 `models.available` 에 적고,
예산에 맞춰 역할마다 고른다 (GPT · Gemini · Composer · Claude 등 섞어도 됨). 감지 안 된 slug 는 쓰지 않는다. `inherit` · `auto` 허용.

```json
"models": {
  "host": "cursor",
  "budget": "medium",
  "available": ["<감지된 slug>", "..."],
  "judgment": "<가장 강한 추론 모델>",
  "build": "<코드용 중간 모델>",
  "run": "<싸고 빠른 모델>"
}
```

현재값: `node tools/models.cjs --table`.

## 구성

| 경로 | 내용 |
|---|---|
| `.claude-plugin/` · `.cursor-plugin/` | 플러그인 · 마켓플레이스 매니페스트 |
| `skills/vibe-setup/` | 온보딩 |
| `skills/vibe-doctor/` | 환경 점검 |
| `skills/vibe-feature/` | 기능 루프 오케스트레이터 |
| `agents/` | 역할 에이전트 — vibe-judge · vibe-builder · vibe-runner |
| `tools/models.cjs` | 역할 → 모델 해석 |
| `tools/parse-spec-sc.cjs` | spec.md 에서 `**SC-###**` 와 `[N/A: 이유]` 읽기 |
| `tools/drive-scaffold.cjs` | SC 마다 TODO check 가 든 drive · 레시피 뼈대 |
| `tools/evidence-report.cjs` | drive 가 쓰는 캡처 · check · `result.json` · `index.html` |
| `tools/judge-sc-evidence.cjs` | spec ↔ 결과 대조 판정 |
| `tools/resolve-auto-proof.cjs` | spec 번호로 drive 찾기 |
| `tools/run-proof.cjs` | drive 실행 + 판정 한 번에 |
| `scripts/bootstrap.cjs` | 기능별 worktree · DB · 포트 · 서버 (launch · status · doctor · cleanup) |
| `scripts/self-test.cjs` | 판정기 셀프 테스트 (브라우저 없이) |
| `lib/config.cjs` | `vibe.config.json` 로더 |
| `templates/` | `vibe.config.json` 기본값 · 라우팅 규칙 |

도구는 플러그인 안에 두고 `${CLAUDE_PLUGIN_ROOT}` 로 부른다. 사용자 레포에는 `vibe.config.json` 과 기능별 drive · 레시피만 남는다.

## 판정 규칙

| 실패 | 조건 |
|---|---|
| 증명 없음 | spec 의 SC 중 check 가 없는 것 |
| 엉뚱한 SC | spec 에 없는 SC id |
| 수단 이상 | via 가 `screen` · `test` · `na` 가 아님 |
| 구현 중 N/A | spec 에 `[N/A: …]` 가 없는데 na |
| 캡처 없음 | screen 인데 `shots[]` PNG 가 결과 폴더에 없음 |
| 테스트 못 찾음 · 실패 | test 인데 vitest/pytest JSON 리포트에 SC id 테스트가 없거나 실패 |
| 미완 | TODO 가 남았거나 ok:false |

테스트 리포트 경로는 `testReports` 설정 (`{runId}` 치환 가능) 또는 check 의 `testReport`.

## 판정이 못 하는 것

근거가 SC 문장의 *뜻*을 재는지는 사람이 본다. 보고서의 SC 표를 줄마다 확인.

## License

MIT
