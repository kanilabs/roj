#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Run a command on the X display of a headless GNOME Shell with its own
# settings, so the desktop app never opens in your session:
#
#   scripts/desktop-sandbox.sh tests/desktop/smoke.sh
#   scripts/desktop-sandbox.sh -s org.gnome.desktop.interface,color-scheme,prefer-dark COMMAND...
set -euo pipefail
export ROJ_GSETTINGS=""
while [ "${1:-}" = -s ]; do ROJ_GSETTINGS+=" $2"; shift 2; done

box=$(mktemp -d "${TMPDIR:-/tmp}/roj-desktop.XXXXXX")
clean() {
  # The portals mount folders here and let go of them a moment after the session.
  for _ in 1 2 3 4 5; do command rm -rf "$box" 2>/dev/null && return; sleep 0.5; done
  echo "left behind: $box" >&2
}
trap clean EXIT
mkdir -p "$box"/{data,config,cache,runtime}
chmod 700 "$box/runtime"
unset WAYLAND_DISPLAY DISPLAY XAUTHORITY
export BOX=$box XDG_DATA_HOME=$box/data XDG_CONFIG_HOME=$box/config XDG_CACHE_HOME=$box/cache XDG_RUNTIME_DIR=$box/runtime
export XDG_CURRENT_DESKTOP=GNOME

# Everything the session itself prints goes to a log; the command keeps the terminal.
exec 3>&1 4>&2
dbus-run-session -- bash -c '
gsettings set org.gnome.shell welcome-dialog-last-shown-version 999
gsettings set org.gnome.desktop.interface enable-animations false
for s in $ROJ_GSETTINGS; do IFS=, read -r schema key value <<<"$s"; gsettings set "$schema" "$key" "$value"; done
gnome-shell --headless --wayland --virtual-monitor 1920x1200 >"$BOX/shell.log" 2>&1 &
shell=$!
trap "kill $shell 2>/dev/null; wait $shell 2>/dev/null || true" EXIT
for _ in $(seq 100); do
  auth=$(ls "$XDG_RUNTIME_DIR"/.mutter-Xwaylandauth.* 2>/dev/null | head -1 || true)
  number=$(grep -o "display :[0-9]*" "$BOX/shell.log" | head -1 | cut -d" " -f2 || true)
  [ -n "$auth" ] && [ -n "$number" ] && break
  sleep 0.2
done
[ -n "$auth" ] || { { echo "GNOME Shell did not start:"; tail -20 "$BOX/shell.log"; } >&4; exit 1; }
export DISPLAY=$number XAUTHORITY=$auth WAYLAND_DISPLAY=$(cd "$XDG_RUNTIME_DIR" && ls -d wayland-? | head -1)
# A new session starts in the overview, where X11 windows are not drawn until it
# closes. While the shell is starting it opens again, so close it until it stays so.
overview() {
  gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
    --method "org.freedesktop.DBus.Properties.$1" org.gnome.Shell OverviewActive "${@:2}"
}
closed=0
for _ in $(seq 75); do
  if overview Get | grep -q false; then closed=$((closed + 1)); else closed=0; overview Set "<false>"; fi
  [ "$closed" = 10 ] && break
  sleep 0.2
done
[ "$closed" = 10 ] || { echo "GNOME Shell stays in the overview" >&4; exit 1; }
"$@" >&3 2>&4
' _ "$@" >"$box/session.log" 2>&1
