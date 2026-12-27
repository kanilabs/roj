#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Install, update, start and uninstall the Linux packages as a user would.
# It installs system packages with sudo: for CI and containers, not your computer.
# Needs an X display with a window manager, like smoke.sh.
#
#   tests/desktop/packages.sh OLDER.deb NEW.deb NEW.AppImage
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
older=$(realpath "$1") new=$(realpath "$2") appimage=$(realpath "$3")
fail() { echo "FAILED: $1"; exit 1; }
version() { dpkg-query -W -f '${Version}' roj-desktop; }
if dpkg-query -W roj-desktop >/dev/null 2>&1; then fail "roj-desktop is already installed here"; fi

sudo apt-get install -y --no-install-recommends "$older" >/dev/null
[ "$(version)" = 0.0.1 ] || fail "the older version is not installed"
sudo apt-get install -y --no-install-recommends "$new" >/dev/null
[ "$(version)" = "$(dpkg-deb -f "$new" Version)" ] || fail "apt did not update"
desktop-file-validate /usr/share/applications/roj-desktop.desktop
mapfile -t files < <(dpkg -L roj-desktop | while read -r f; do [ -d "$f" ] || echo "$f"; done)
printf '%s\n' "${files[@]}"
if ldd /usr/bin/roj-desktop | grep 'not found'; then fail "a library is missing"; fi
"$here/smoke.sh" /usr/bin/roj-desktop
sudo apt-get remove -y roj-desktop >/dev/null
for f in "${files[@]}"; do [ ! -e "$f" ] || fail "$f is still there"; done
echo "deb: ok"

chmod +x "$appimage"
"$here/smoke.sh" "$appimage" "$here/../../build/desktop-shots/appimage"
echo "AppImage: ok"
