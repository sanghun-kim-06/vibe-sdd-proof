---
name: vibe-setup
description: vibe-sdd-proof 온보딩. 도구 확인 · Spec Kit 설치 · GitHub 레포 · 폴더 구조 · 서버/DB 설정을 묻고 vibe.config.json 을 쓴 뒤 끝까지 한 번 돌려 본다. "/vibe-setup", "vibe 세팅", "처음 설정" 에 쓴다. 다시 돌려도 기존 선택은 유지한다.
---

# vibe-setup

`P` = 이 플러그인 루트 (`${CLAUDE_PLUGIN_ROOT}`). 프로젝트 루트에서 진행한다.

감지 → 질문 → 쓰기 → 검증. 이미 정해진 값은 현재값으로 보여 주고 바꿀 때만 묻는다.
질문은 AskUserQuestion, 한 번에 최대 4개. 단계마다 한 줄 상태: `[setup] <단계> ok|건너뜀|막힘 — …`

## 1. 도구

| 도구 | 확인 | 없을 때 |
|---|---|---|
| git | `git --version` | 설치 안내 후 멈춤 |
| gh | `gh auth status` | `gh auth login` 안내 (사용자가 직접) |
| node ≥ 18 | `node --version` | 설치 안내 후 멈춤 |
| uv | `uv --version` | `https://docs.astral.sh/uv/` 설치 안내 |

설치는 대신 하지 않는다. 안내만.

## 2. Spec Kit

- `.specify/` 와 `/speckit-*` 스킬이 있으면 건너뜀.
- 없으면 동의를 받고:
  `uvx --from git+https://github.com/github/spec-kit.git specify init --here --force --non-interactive --integration claude`
  (Windows 는 `--script ps` 또는 Git Bash 면 `--script sh`)
- Windows 에서 `pywin32 … os error 32` 나 uv 캐시 lock 대기가 나면: 별도 캐시로 다시 — `UV_CACHE_DIR=<임시폴더> uvx …`
- 옛 문서의 `--ai claude` 는 지금 Spec Kit 에 없다.

## 3. GitHub · 레포

- `git rev-parse --show-toplevel` 이 실패하면 `git init` 할지 묻는다.
- `git remote -v` 가 비면: `gh repo create <이름> --private|--public --source . --push` 할지 묻는다. 공개 범위는 사용자가 고른다. 동의 없이 만들지 않는다.
- 기본 브랜치(`git symbolic-ref refs/remotes/origin/HEAD`)를 `worktree.base` 기본값으로.

## 4. 폴더 · worktree

`P/templates/vibe.config.json` 기본값을 보여 주고 바꿀 것만 묻는다.

- `specsDir` (Spec Kit 기본 `specs`)
- `featuresDir` · `drivesDir` · `evidenceDir`
- `worktree.enabled` · `worktree.root` (기본 `../{repo}-{NNN}`) · `worktree.branch`
- `worktree.setup` — 새 worktree 에서 의존성 설치 (예: `npm ci`, `uv sync`). worktree 엔 node_modules 같은 무시 파일이 없다.

## 5. 서버 · DB (해당 없으면 비워 둠)

- 화면이 있는 앱인가? 없으면 서버 · playwright 단계 건너뜀 (SC 는 test 로만 증명).
- `server.start` — 포트는 `{port}` 또는 env `PORT` 로 받게. 예: `npm run dev -- --port {port}`
- `server.healthz` · `server.portBase` · `server.forbiddenPorts` (이미 쓰는 포트)
- `db.name` · `db.create` · `db.migrate` · `db.seed` — `{NNN}` `{db}` 치환
- 테스트 리포트: vitest `--reporter=json --outputFile=<testReports.vitest>`, pytest `pytest-json-report --json-report-file=<testReports.pytest>`
- playwright 가 프로젝트에 없으면 `npm i -D playwright && npx playwright install chromium` 안내

## 6. 쓰기

- 프로젝트 루트 `vibe.config.json` (있으면 바뀐 키만 갱신)
- `P/templates/rules/routing.md` 한 줄을 `CLAUDE.md` 와 `AGENTS.md` 에 추가 (이미 있으면 생략, 기존 내용은 지우지 않음). Cursor 를 쓰면 `.cursor/rules/vibe.mdc` 에도.
- `.gitignore` 에 `evidenceDir` 추가

## 7. 검증

1. `node "P/scripts/self-test.cjs"` — 임시 폴더에서 scaffold → TODO 상태 judge FAIL → 채운 뒤 judge PASS 를 확인하고 지운다.
2. 서버가 설정돼 있으면 `node "P/scripts/bootstrap.cjs" launch --number 999 --slug setup-check --no-worktree` → `doctor --number 999` → `cleanup --number 999`.

끝 줄:

```text
[setup] ok — 이제 «이런 기능 만들어줘» 라고 말하면 된다
```
