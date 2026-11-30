# vibe-sdd-proof

말로 기능을 요청하면 SDD(spec → plan → tasks → implement)를 끝까지 돌리고,
spec 의 성공 기준(SC)마다 자동 테스트로 증명한 **보고서 한 장**을 내놓는 하네스.
사람은 보고서만 보고 판단한다.

> 상태: 골격. 스크립트는 아직 옮기는 중.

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

## 구성

| 경로 | 내용 |
|---|---|
| `.claude-plugin/` · `.cursor-plugin/` | 플러그인 · 마켓플레이스 매니페스트 |
| `skills/vibe-setup/` | 온보딩 |
| `skills/vibe-doctor/` | 환경 점검 |
| `skills/vibe-feature/` | 기능 루프 오케스트레이터 |
| `tools/` | parse-spec-sc · drive-scaffold · evidence-report · judge-sc-evidence (이식 예정) |
| `scripts/` | bootstrap (이식 예정) |
| `templates/` | `vibe.config.json` 기본값 · 라우팅 규칙 |

도구는 플러그인 안에 두고 `${CLAUDE_PLUGIN_ROOT}` 로 부른다. 사용자 레포에는 설정과 기능별 drive 만 남는다.

## 판정이 못 하는 것

근거가 SC 문장의 *뜻*을 재는지는 사람이 본다. 보고서의 SC 표를 줄마다 확인.

## License

MIT
