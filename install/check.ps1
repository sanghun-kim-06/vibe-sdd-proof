# vibe-sdd-proof 준비물 확인 (Windows)
#
#   irm https://raw.githubusercontent.com/sanghun-kim-06/vibe-sdd-proof/main/install/check.ps1 | iex
#   또는 내려받아:  powershell -ExecutionPolicy Bypass -File check.ps1 [-Install]
#
# 확인만 한다. -Install 을 붙이면 빠진 것을 winget 으로 설치한다 (사용자가 직접 붙였을 때만).
# GitHub 로그인(gh auth login)은 대신 하지 않는다 — 안내만.
param([switch]$Install)

$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

function Get-Ver([string]$cmd, [string[]]$a) {
  $c = Get-Command $cmd -ErrorAction SilentlyContinue
  if (-not $c) { return $null }
  try { return ((& $cmd @a 2>$null) | Select-Object -First 1) } catch { return $null }
}

$items = @(
  @{ name = 'git';  ver = (Get-Ver 'git' @('--version'));  winget = 'Git.Git';            why = '버전 관리' },
  @{ name = 'gh';   ver = (Get-Ver 'gh' @('--version'));   winget = 'GitHub.cli';         why = 'PR 만들기' },
  @{ name = 'node'; ver = (Get-Ver 'node' @('--version')); winget = 'OpenJS.NodeJS.LTS';  why = '증명 도구 (18 이상)' },
  @{ name = 'uv';   ver = (Get-Ver 'uv' @('--version'));   winget = 'astral-sh.uv';       why = 'Spec Kit 설치' }
)

$browser = $null
foreach ($p in @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
                 "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
                 "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
                 "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
                 "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe")) {
  if ($p -and (Test-Path $p)) { $browser = $p; break }
}

$missing = @()
Write-Host ''
Write-Host 'vibe-sdd-proof 준비물'
Write-Host '---------------------'
foreach ($i in $items) {
  $ok = [bool]$i.ver
  if ($i.name -eq 'node' -and $ok) {
    $major = [int](($i.ver -replace '^v', '').Split('.')[0])
    if ($major -lt 18) { $ok = $false; $i.ver = "$($i.ver) (18 이상 필요)" }
  }
  if ($ok) { Write-Host ("  [ok]   {0,-5} {1}" -f $i.name, $i.ver) }
  else { Write-Host ("  [없음] {0,-5} {1} — winget install {2}" -f $i.name, $i.why, $i.winget); $missing += $i }
}
if ($browser) { Write-Host ("  [ok]   브라우저 {0}" -f (Split-Path $browser -Leaf)) }
else { Write-Host '  [없음] 브라우저 화면 증명용 — Chrome 또는 Edge 설치 (또는 나중에 npx playwright install chromium)' }

$ghAuth = $false
if (Get-Command gh -ErrorAction SilentlyContinue) {
  gh auth status *> $null
  $ghAuth = ($LASTEXITCODE -eq 0)
  if ($ghAuth) { Write-Host '  [ok]   GitHub 로그인' } else { Write-Host '  [아직] GitHub 로그인 — 터미널에서 직접: gh auth login' }
}

if ($Install -and $missing.Count) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Host ''
    Write-Host 'winget 이 없어 자동 설치를 못 한다. 위 이름으로 직접 설치해 줘.'
  } else {
    foreach ($m in $missing) {
      Write-Host ''
      Write-Host "설치: $($m.name) ($($m.winget))"
      winget install --id $m.winget -e --accept-source-agreements --accept-package-agreements
    }
    Write-Host ''
    Write-Host '설치 끝. 새 터미널을 열고 이 스크립트를 한 번 더 돌려 확인해 줘.'
  }
}

Write-Host ''
if (-not $missing.Count -and $ghAuth) {
  Write-Host '준비 끝. Claude Code 에서:'
  Write-Host '  /plugin marketplace add sanghun-kim-06/vibe-sdd-proof'
  Write-Host '  /plugin install vibe-sdd-proof'
  Write-Host '  (프로젝트 폴더에서) /vibe-setup'
} elseif ($missing.Count -and -not $Install) {
  Write-Host '빠진 것을 한 번에 설치하려면 -Install 을 붙여 다시 실행:'
  Write-Host '  powershell -ExecutionPolicy Bypass -File check.ps1 -Install'
}
Write-Host ''
Write-Host '참고: Windows 에서 Spec Kit 설치가 «pywin32 … os error 32» 나 «lock» 으로 멈추면 /vibe-setup 이 다른 캐시 폴더로 다시 시도한다.'
