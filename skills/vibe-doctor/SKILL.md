---
name: vibe-doctor
description: vibe-sdd-proof 환경 점검. vibe-setup 의 확인 항목만 다시 돌려 빠진 것 · 깨진 것을 표로 보여 준다. 고치지는 않는다. "/vibe-doctor", "vibe 안 돼", "환경 점검" 에 쓴다.
---

# vibe-doctor

> 상태: 뼈대.

읽기만 한다. 결과 표: 항목 / ok·fail / 고치는 법(명령 또는 `/vibe-setup`).

- 도구: git · gh 로그인 · node · uv
- Spec Kit: `.specify/` · 스킬
- `vibe.config.json` 있음 · 스키마 맞음 · 가리키는 폴더 실재
- 서버 기동 명령 실행 가능 · healthz 응답 (설정된 경우)
- judge 셀프 테스트 (예시 spec)
