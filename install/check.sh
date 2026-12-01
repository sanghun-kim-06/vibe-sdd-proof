#!/usr/bin/env bash
# vibe-sdd-proof 준비물 확인 (macOS · Linux · Git Bash)
#
#   curl -fsSL https://raw.githubusercontent.com/sanghun-kim-06/vibe-sdd-proof/main/install/check.sh | bash
#
# 확인 · 안내만 한다. 설치는 하지 않는다.
set -u

ok=1
line() { printf '  %-7s %-6s %s\n' "$1" "$2" "$3"; }
hint() {
  case "$(uname -s)" in
    Darwin) echo "brew install $1" ;;
    Linux) echo "$2" ;;
    *) echo "winget install $3" ;;
  esac
}

echo
echo 'vibe-sdd-proof 준비물'
echo '---------------------'
check() { # name cmd brew linux winget why
  if command -v "$2" >/dev/null 2>&1; then
    line '[ok]' "$1" "$("$2" --version 2>/dev/null | head -1)"
  else
    line '[없음]' "$1" "$6 — $(hint "$3" "$4" "$5")"; ok=0
  fi
}
check git git git 'sudo apt install git' Git.Git '버전 관리'
check gh gh gh 'https://cli.github.com' GitHub.cli 'PR 만들기'
check node node node 'https://nodejs.org (18 이상)' OpenJS.NodeJS.LTS '증명 도구'
check uv uv uv 'curl -LsSf https://astral.sh/uv/install.sh | sh' astral-sh.uv 'Spec Kit 설치'

if command -v node >/dev/null 2>&1; then
  major=$(node --version | sed 's/^v//; s/\..*//')
  [ "$major" -lt 18 ] && { line '[없음]' node "18 이상 필요 (지금 $(node --version))"; ok=0; }
fi

browser=''
for b in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge; do
  command -v "$b" >/dev/null 2>&1 && { browser=$b; break; }
done
[ -z "$browser" ] && [ -d '/Applications/Google Chrome.app' ] && browser='Google Chrome'
[ -z "$browser" ] && [ -d '/Applications/Microsoft Edge.app' ] && browser='Microsoft Edge'
for w in "/c/Program Files/Google/Chrome/Application/chrome.exe" "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"; do
  [ -z "$browser" ] && [ -f "$w" ] && browser=$(basename "$w")
done
if [ -n "$browser" ]; then line '[ok]' 브라우저 "$browser"
else line '[없음]' 브라우저 '화면 증명용 — Chrome/Edge 설치 (또는 나중에 npx playwright install chromium)'; fi

if command -v gh >/dev/null 2>&1; then
  if gh auth status >/dev/null 2>&1; then line '[ok]' GitHub '로그인됨'
  else line '[아직]' GitHub '터미널에서 직접: gh auth login'; ok=0; fi
fi

echo
if [ "$ok" = 1 ]; then
  echo '준비 끝. Claude Code 에서:'
  echo '  /plugin marketplace add sanghun-kim-06/vibe-sdd-proof'
  echo '  /plugin install vibe-sdd-proof'
  echo '  (프로젝트 폴더에서) /vibe-setup'
else
  echo '위 [없음] · [아직] 을 채운 뒤 다시 실행해 줘.'
fi
