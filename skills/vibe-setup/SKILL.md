---
name: vibe-setup
description: vibe-sdd-proof 온보딩. 도구 확인 · Spec Kit 설치 · GitHub 레포 · 폴더 구조 · 서버/DB 설정을 묻고 vibe.config.json 을 쓴 뒤 끝까지 한 번 돌려 본다. "/vibe-setup", "vibe 세팅", "처음 설정" 에 쓴다. 다시 돌려도 기존 선택은 유지한다.
---

# vibe-setup

> 상태: 뼈대. 단계별 명령은 하네스 이식 때 채운다.

감지 → 질문 → 쓰기 → 검증. 이미 있는 값은 현재값으로 보여 주고 바꿀 때만 묻는다.
질문은 AskUserQuestion 으로, 한 번에 최대 4개.

## 1. 도구 확인
- git · gh (`gh auth status`) · node · uv
- 없으면 설치 명령만 안내하고 멈춘다. 대신 설치하지 않는다.

## 2. Spec Kit
- `.specify/` 가 없으면: `uvx --from git+https://github.com/github/spec-kit.git specify init --here --ai claude`
- 있으면 버전만 보여 준다.

## 3. GitHub · 레포
- git 저장소인지, remote 가 있는지.
- remote 없음 → `gh repo create` 할지 묻는다 (공개 범위 포함). 사용자 동의 없이 만들지 않는다.
- 기본 브랜치 · 기능 브랜치 규칙 (기본 `plan/{NNN}-{slug}`).

## 4. 폴더 구조
- specs 폴더, 증거 폴더(drive · features), 보고서 출력 폴더, worktree 위치.
- 기본값은 `templates/vibe.config.json`.

## 5. 서버 · DB (없으면 건너뜀)
- 서버 기동 명령 · healthz 경로 · 포트 시작값 · 쓰면 안 되는 포트
- DB 생성 · 마이그레이션 명령 (기능마다 `{NNN}` 치환)

## 6. 쓰기
- 프로젝트 루트 `vibe.config.json`
- 라우팅 규칙: `templates/rules/` → 프로젝트 (`CLAUDE.md` · `AGENTS.md` · `.cursor/rules/`) 에 한 줄 추가. 기존 내용은 지우지 않는다.

## 7. 검증
- 예시 spec 으로 scaffold → judge 가 끝까지 도는지 (`${CLAUDE_PLUGIN_ROOT}/tools/…`).
- 결과 한 줄: `vibe-setup ok — 다음: «이런 기능 만들어줘»`
