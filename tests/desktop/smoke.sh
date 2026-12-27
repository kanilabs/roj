#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Start the real desktop app on the current X display and check its windows:
# they exist, stand where they were saved, are drawn, and only the pinned one
# is on top. smoke.ps1 is the same test for Windows.
# Run it in scripts/desktop-sandbox.sh, or under Xvfb with a window manager.
#
#   tests/desktop/smoke.sh [APP] [FOLDER FOR PICTURES]
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
app=${1:-$root/desktop/src-tauri/target/release/roj-desktop}
pictures=${2:-$root/build/desktop-shots}
[ -n "${DISPLAY:-}" ] || { echo "no X display"; exit 1; }
mkdir -p "$pictures"

home=$(mktemp -d "${TMPDIR:-/tmp}/roj-smoke.XXXXXX")
export XDG_CONFIG_HOME=$home/config XDG_DATA_HOME=$home/data XDG_CACHE_HOME=$home/cache ROJ_NOW=2026-12-17T10:30
saved=$XDG_CONFIG_HOME/io.github.kanilabs.roj/widgets.json
mkdir -p "$(dirname "$saved")" "$XDG_DATA_HOME" "$XDG_CACHE_HOME"
cat >"$saved" <<'JSON'
{"language": "", "widgets": [
  {"id": "1", "kind": "today", "size": "medium", "onTop": true, "position": [60, 80]},
  {"id": "2", "kind": "month", "size": "large", "onTop": false, "position": [440, 80]},
  {"id": "3", "kind": "upcoming", "size": "medium", "onTop": false, "position": [60, 300]}]}
JSON

"$app" --at-login >"$pictures/app.log" 2>&1 &
pid=$!
cleanup() { kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; for _ in 1 2 3 4; do command rm -rf "$home" 2>/dev/null && return; sleep 0.5; done; }
trap cleanup EXIT
fail() { echo "FAILED: $1"; tail -20 "$pictures/app.log"; exit 1; }

windows() {
  xprop -root _NET_CLIENT_LIST 2>/dev/null | grep -o '0x[0-9a-f]*' | while read -r id; do
    [ "$(xprop -id "$id" _NET_WM_PID | grep -o '[0-9]*$')" = "$pid" ] && echo "$id"
  done || true
}
for _ in $(seq 150); do
  kill -0 "$pid" 2>/dev/null || fail "the app ended"
  # The pages report their language after they have drawn.
  [ "$(windows | wc -l)" = 3 ] && grep -q '"language": "ckb"' "$saved" && break
  sleep 0.2
done
[ "$(windows | wc -l)" = 3 ] || fail "expected 3 windows, found $(windows | wc -l)"
grep -q '"language": "ckb"' "$saved" || fail "the pages did not load"
sleep 2

above=0
for id in $(windows); do
  at=$(xwininfo -id "$id" | awk '/Absolute upper-left X/{x=$4} /Absolute upper-left Y/{y=$4} /Width/{w=$2} /Height/{h=$2} END{print x","y" "w"x"h}')
  state=$(xprop -id "$id" _NET_WM_STATE)
  echo "$id $at ${state#*= }"
  case "$at" in
    "60,80 340x170") grep -q ABOVE <<<"$state" || fail "the pinned widget is not on top"; above=1 ;;
    "440,80 400x520"|"60,300 340x220") ! grep -q ABOVE <<<"$state" || fail "a widget that is not pinned is on top" ;;
    *) fail "a widget is at $at, not where it was saved" ;;
  esac
  grep -q SKIP_TASKBAR <<<"$state" || fail "a widget is in the taskbar"
  picture=$pictures/widget-${at%% *}.png
  import -window "$id" "$picture"
  [ "$(identify -format %k "$picture")" -gt 20 ] || fail "the widget at $at is blank"
done
[ "$above" = 1 ] || fail "no pinned widget"

# Starting it again opens the widgets page in the running copy.
"$app" >>"$pictures/app.log" 2>&1
for _ in $(seq 50); do [ "$(windows | wc -l)" = 4 ] && break; sleep 0.2; done
[ "$(windows | wc -l)" = 4 ] || fail "a second start did not open the widgets page"
page=$(for id in $(windows); do xwininfo -id "$id" | grep -q 'Width: 860' && echo "$id"; done || true)
[ -n "$page" ] || fail "no widgets page of the expected width"
for _ in $(seq 40); do
  import -window "$page" "$pictures/page.png"
  # Only the right side: without a compositor, widgets show through an undrawn page.
  colours=$(convert "$pictures/page.png" -crop 400x600+455+20 -format %k info:)
  [ "$colours" -gt 20 ] && break
  sleep 0.5
done
[ "$colours" -gt 20 ] || fail "the widgets page is blank"
import -window root "$pictures/screen.png" 2>/dev/null || true # XWayland has no picture of the whole screen
# Memory of the app and its web processes, in MB.
pids=$(ps -e -o pid=,ppid= | awk -v p="$pid" '{parent[$1]=$2} END{for (i in parent) {j=i; while (j && j!=p) j=parent[j]; if (j==p) print i}}')
for p in $pids; do awk '/^Pss:/{print $2}' "/proc/$p/smaps_rollup" 2>/dev/null || true; done | awk '{s+=$1} END{printf "memory: %d MB\n", s/1024}'
echo "desktop smoke test: ok"
