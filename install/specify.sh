#!/usr/bin/env bash
set -euo pipefail

if version=$(specify --version 2>/dev/null); then
  printf '%s\nSPECIFY_EXE=%s\n' "$version" "$(command -v specify)"
  exit 0
fi

uv_bin_dir="${UV_INSTALL_DIR:-$HOME/.local/bin}"
original_path="$PATH"
installed_uv=false

if ! uv --version >/dev/null 2>&1; then
  if ! "$uv_bin_dir/uv" --version >/dev/null 2>&1; then
    echo 'uv 공식 설치 파일을 받습니다.'
    uv_installer=$(mktemp "${TMPDIR:-/tmp}/vibe-uv.XXXXXX")
    trap 'rm -f "$uv_installer"' EXIT
    curl --fail --silent --show-error --location --connect-timeout 10 \
      --output "$uv_installer" https://astral.sh/uv/install.sh
    UV_INSTALL_DIR="$uv_bin_dir" sh "$uv_installer"
    installed_uv=true
  fi
  export PATH="$uv_bin_dir:$PATH"
fi

uv_command=$(command -v uv)
"$uv_command" --version
tool_bin_dir=$("$uv_command" tool dir --bin)
specify_exe="$tool_bin_dir/specify"
if ! "$specify_exe" --version >/dev/null 2>&1; then
  if [ -e "$specify_exe" ] || [ -L "$specify_exe" ]; then
    "$uv_command" tool install --reinstall specify-cli
  else
    "$uv_command" tool install specify-cli
  fi
fi

"$specify_exe" --version
if ! (PATH="$original_path"; specify --version >/dev/null 2>&1); then
  if [ "$installed_uv" != true ] || [ "$tool_bin_dir" != "$uv_bin_dir" ]; then
    if ! PATH="$original_path" "$uv_command" tool update-shell; then
      printf '새 터미널에서 specify가 보이지 않으면 이 경로를 PATH에 추가하세요: %s\n' "$tool_bin_dir" >&2
    fi
  fi
fi
printf '설치 확인 완료. 현재 세션에서도 아래 실행 파일을 사용할 수 있습니다.\nSPECIFY_EXE=%s\n' "$specify_exe"
