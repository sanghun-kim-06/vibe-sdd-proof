---
name: project-setup
description: 사용자가 지정한 신규 또는 기존 프로젝트에 GitHub Spec Kit와 Codex용 vibe-sdd-proof 확장판을 설정합니다. Unity, 웹 앱, 게임 등에서 "스펙킷과 바이브 세팅해 줘"라는 요청에 사용합니다.
---

# Project Setup

## 1. 대상 프로젝트 확인

사용자가 경로를 지정하면 그 폴더를 사용한다. 경로를 따로 말하지 않았고 현재 프로젝트가 명확하면 현재 프로젝트를 사용한다. Git 저장소라면 저장소 루트와 기본 브랜치를 확인한다. Unity 프로젝트는 `Assets`, `Packages`, `ProjectSettings`가 들어 있는 폴더를 찾는다. 저장소에 프로젝트가 여러 개 있고 Unity 프로젝트 루트와 Git 루트가 다르면, 저장소 전체와 개별 프로젝트 중 어디에 설정할지 확인한다. 홈 폴더나 여러 프로젝트가 모인 폴더만 열려 있다면 대상 경로를 묻는다.

## 2. 준비물 확인과 설치

사용자가 vibe 확장판의 경로를 지정했다면 그 경로를 쓴다. 경로가 없다면 현재 운영체제에서 다음 위치를 먼저 확인한다.

- macOS는 `~/Desktop/Spec-Kit_exp/vibe-sdd-proof-codex`를 확인한다.
- Windows는 PowerShell에서 `[Environment]::GetFolderPath('Desktop')`로 바탕화면을 찾고, 그 아래 `Spec-Kit_exp/vibe-sdd-proof-codex`를 확인한다. OneDrive 등으로 바탕화면 위치가 바뀐 경우에도 실제 경로를 쓴다.

확장판에는 `install/codex.cjs`와 `skills/vibe-setup/SKILL.md`가 있어야 한다. 기본 위치에서 못 찾으면 Windows의 `C:/Tools/Spec-Kit_exp/vibe-sdd-proof-codex`처럼 사용자가 보관한 경로를 묻는다.

### 공용 uv와 Spec Kit CLI

아래 명령은 최초 설치 또는 복구용이다. 프로젝트를 여는 것만으로는 실행하지 않는다. 설정을 요청받으면 `vibe-setup`의 Codex 절차에 따라 다음 순서로 확인한다.

1. 현재 프로젝트에 Spec Kit 초기화나 Codex 통합, vibe 확장·훅 등록이 필요한지 확인한다. 필요한 등록이 모두 되어 있으면 `specify`를 검사하거나 공용 설치 명령을 실행하지 않고, 설정 파일과 스킬을 확인한다.
2. 등록할 항목이 있을 때만 `specify --version`을 실행한다. 성공하면 기존 `specify`를 사용해 프로젝트 설정을 이어간다. `uv`가 없더라도 공용 설치 명령을 실행하지 않는다.
3. **등록할 항목이 있고 `specify --version`을 실행할 수 없거나 실패한 경우에만** 아래에서 운영체제에 맞는 명령 하나를 실행한다. 설정 파일 누락이나 프로젝트 명령 오류만으로 정상 CLI를 다시 설치하지 않는다.

**Mac (zsh 또는 Bash)**

```bash
bash "$HOME/Desktop/Spec-Kit_exp/vibe-sdd-proof-codex/install/specify.sh"
```

**Windows (PowerShell)**

```powershell
& (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Spec-Kit_exp\vibe-sdd-proof-codex\install\specify.ps1')
```

확장판이 다른 곳에 있으면 확인한 확장판 경로의 `install/specify.sh` 또는 `install/specify.ps1`을 실행한다. 설치가 성공하면 출력된 `SPECIFY_EXE=` 실행 경로로 같은 대화에서 설정을 이어간다. 이후 다른 프로젝트에서 `specify`가 작동하면 설치 명령을 다시 실행하지 않는다.

### 프로젝트 설정

대상 프로젝트의 루트에서 진행한다. Git 저장소가 있으면 기본 브랜치를 확인한다. Codex용 Spec Kit와 vibe가 이미 설정되어 있으면 파일과 훅을 확인하고 기존 설정을 유지한다. vibe 스킬 연결이 없으면 확장판과 프로젝트의 실제 경로를 각각 `dist`, `target` 변수에 넣고 현재 셸에 맞는 명령을 실행한다.

**macOS (zsh 또는 Bash)**

```bash
node "$dist/install/codex.cjs" "$target"
```

**Windows (PowerShell)**

```powershell
node (Join-Path $dist 'install/codex.cjs') $target
```

이어 같은 대화에서 `vibe-setup`의 Codex 절차를 따른다. PowerShell에서 새로 초기화하는 프로젝트는 `--script ps`를 사용한다. Git Bash를 사용하는 새 프로젝트는 `--script sh`를 사용한다. 기존 프로젝트는 이미 설정한 Spec Kit 스크립트 형식을 유지한다. Spec Kit 초기화 또는 Codex 통합 추가가 끝나면 vibe 증명 확장을 등록하고 프로젝트 설정을 작성한다.

## 3. Unity 프로젝트 설정

기존 Unity 프로젝트 구조를 유지한다. 웹 서버, 브라우저, 데이터베이스를 사용하는 프로젝트라면 해당 항목을 설정하고, 사용하지 않으면 비워 둔다. 기존 Unity 테스트 명령은 vibe의 공통 검사에 연결할 수 있다. 현재 성공 기준별 판정기는 Vitest 또는 pytest JSON을 읽는다. Unity의 NUnit XML 결과와 네이티브 게임 화면을 성공 기준별 보고서에 넣으려면 별도 연동이 필요하므로, 실제로 검증할 수 있는 범위를 정확히 안내한다.

## 4. 설치 확인

vibe 스킬 연결, Codex용 Spec Kit 스킬, `vibe.config.json`, 그리고 vibe 증명 훅 5개의 등록 상태를 확인한다. 새로 설정한 항목, 이미 있던 설정, 진행을 막는 문제가 있으면 함께 알려 준다. 이번 요청 범위는 설치와 확인까지다.
