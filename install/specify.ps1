$ErrorActionPreference = 'Stop'

function Test-ExecutableVersion([string]$Executable) {
    if (-not $Executable -or -not (Test-Path -LiteralPath $Executable -PathType Leaf)) { return $false }
    try {
        & $Executable --version 2>$null | Out-Null
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    }
}

$originalSpecify = (Get-Command specify -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (Test-ExecutableVersion $originalSpecify) {
    & $originalSpecify --version
    Write-Output "SPECIFY_EXE=$originalSpecify"
    return
}

$originalPath = $env:Path
$installedUv = $false
$uvBinDir = if ($env:UV_INSTALL_DIR) { $env:UV_INSTALL_DIR } else { Join-Path $HOME '.local/bin' }
$uvExecutable = Join-Path $uvBinDir 'uv.exe'

$uvCommand = (Get-Command uv -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not (Test-ExecutableVersion $uvCommand)) {
    if (-not (Test-ExecutableVersion $uvExecutable)) {
        Write-Host 'uv 공식 설치 파일을 받습니다.'
        $previousInstallDir = $env:UV_INSTALL_DIR
        try {
            $env:UV_INSTALL_DIR = $uvBinDir
            $installer = Invoke-RestMethod -Uri 'https://astral.sh/uv/install.ps1' -TimeoutSec 30
            & ([scriptblock]::Create($installer))
            $installedUv = $true
        } finally {
            $env:UV_INSTALL_DIR = $previousInstallDir
        }
    }
    $uvCommand = $uvExecutable
    $env:Path = "$uvBinDir;$env:Path"
}
& $uvCommand --version
if ($LASTEXITCODE -ne 0) { throw 'uv를 실행하지 못했습니다.' }
$toolBinDir = & $uvCommand tool dir --bin
if ($LASTEXITCODE -ne 0) { throw 'uv 도구 설치 경로를 확인하지 못했습니다.' }
$specifyExecutable = Join-Path $toolBinDir 'specify.exe'

if (-not (Test-ExecutableVersion $specifyExecutable)) {
    if (Test-Path -LiteralPath $specifyExecutable) {
        & $uvCommand tool install --reinstall specify-cli
    } else {
        & $uvCommand tool install specify-cli
    }
    if ($LASTEXITCODE -ne 0) { throw 'Spec Kit CLI 설치에 실패했습니다.' }
}

$env:Path = "$toolBinDir;$env:Path"
& $specifyExecutable --version
if ($LASTEXITCODE -ne 0) { throw '공용 specify를 실행하지 못했습니다.' }

$currentPath = $env:Path
try {
    $env:Path = $originalPath
    if (-not $installedUv -or $toolBinDir -ne $uvBinDir) {
        & $uvCommand tool update-shell
        if ($LASTEXITCODE -ne 0) { Write-Warning "새 터미널에서 specify가 보이지 않으면 이 경로를 PATH에 추가하세요: $toolBinDir" }
    }
} finally {
    $env:Path = $currentPath
}
Write-Host '설치 확인 완료. 현재 세션에서도 아래 실행 파일을 사용할 수 있습니다.'
Write-Output "SPECIFY_EXE=$specifyExecutable"
