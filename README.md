# vibe-sdd-proof

말로 기능을 요청하면 SDD(spec → plan → tasks → implement)를 끝까지 돌리고,
spec 의 성공 기준(SC)마다 자동 테스트로 증명한 **보고서 한 장**을 내놓는 하네스.
사람은 보고서만 보고 판단한다.

> 상태: 골격. 스크립트는 아직 옮기는 중.

## 흐름

1. «이런 기능 만들어줘» → `vibe-feature` 스킬
2. 기능 전용 worktree · DB · 포트 (bootstrap)
3. speckit: specify → clarify(질문 있을 때만 멈춤) → plan → tasks → analyze → implement
4. SC 마다 증명 — `screen`(브라우저 캡처) / `test`(vitest·pytest) / `na`(spec 에 미리 표시한 것만)
5. 판정: SC 빠짐·수단 불일치·근거 없음이면 실패
6. 보고서 `index.html` — 맨 위 SC 표, 아래 캡처 갤러리
7. «됐다» → PR. «머지해» → 머지

## 구성 (예정)

| 경로 | 내용 |
|---|---|
| `skills/vibe-feature/` | 오케스트레이터 스킬 |
| `scripts/` | bootstrap (worktree · DB · 포트 · 서버) |
| `tools/` | parse-spec-sc · drive-scaffold · evidence-report · judge-sc-evidence · resolve-auto-proof |
| `rules/` | 라우팅 · worktree 규칙 |
| `examples/` | 예시 drive · 보고서 |
| `vibe.config.example.json` | 프로젝트별 설정 (경로 · DB · 서버 기동 명령) |

## 판정이 못 하는 것

근거가 SC 문장의 *뜻*을 재는지는 사람이 본다. 보고서의 SC 표를 줄마다 확인.

## License

MIT
