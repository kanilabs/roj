#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Start the real desktop app on the current X display and check its windows:
# they exist, stand where they were saved, are drawn, and are above or below
# other windows as chosen. With xdotool it also drags two of them. smoke.ps1 is the same test for Windows.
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
{"language": "", "updates": true, "widgets": [
  {"id": "1", "kind": "today", "size": "medium", "onTop": true, "position": [60, 80]},
  {"id": "2", "kind": "month", "size": "medium", "onTop": false, "position": [440, 80]},
  {"id": "3", "kind": "upcoming", "size": "medium", "position": [60, 300]},
  {"id": "4", "kind": "countdown", "size": "medium", "layer": "below", "position": [60, 540]},
  {"id": "5", "kind": "clock", "size": "small", "opacity": 60, "locked": true, "position": [800, 80]},
  {"id": "6", "kind": "converter", "size": "medium", "position": [440, 440]}]}
JSON

# A release far newer than this one, where the app looks for updates.
mkdir "$home/release"
echo '{"tag_name": "v99.0.0", "assets": [{"name": "Roj-Linux-99.0.0-x86_64.AppImage"}]}' >"$home/release/latest.json"
python3 -u -m http.server 0 --bind 127.0.0.1 --directory "$home/release" >"$home/release.log" 2>&1 &
server=$!
for _ in $(seq 50); do grep -q 'port [0-9]' "$home/release.log" && break; sleep 0.1; done
export ROJ_RELEASE=http://127.0.0.1:$(sed -n 's/.*port \([0-9]*\).*/\1/p' "$home/release.log")/latest.json

"$app" --at-login >"$pictures/app.log" 2>&1 &
pid=$!
cleanup() { kill "$pid" "$server" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; for _ in 1 2 3 4; do command rm -rf "$home" 2>/dev/null && return; sleep 0.5; done; }
trap cleanup EXIT
fail() { echo "FAILED: $1"; tail -20 "$pictures/app.log"; exit 1; }

windows() {
  xprop -root _NET_CLIENT_LIST 2>/dev/null | grep -o '0x[0-9a-f]*' | while read -r id; do
    [ "$(xprop -id "$id" _NET_WM_PID | grep -o '[0-9]*$')" = "$pid" ] && echo "$id"
  done || true
}
for _ in $(seq 150); do
  kill -0 "$pid" 2>/dev/null || fail "the app ended"
  # The first page to draw reports the language; the others may still be drawing.
  [ "$(windows | wc -l)" = 6 ] && grep -q '"language": "ckb"' "$saved" && break
  sleep 0.2
done
[ "$(windows | wc -l)" = 6 ] || fail "expected 6 windows, found $(windows | wc -l)"
grep -q '"language": "ckb"' "$saved" || fail "the pages did not load"
sleep 2

above=0 below=0
for id in $(windows); do
  at=$(xwininfo -id "$id" | awk '/Absolute upper-left X/{x=$4} /Absolute upper-left Y/{y=$4} /Width/{w=$2} /Height/{h=$2} END{print x","y" "w"x"h}')
  state=$(xprop -id "$id" _NET_WM_STATE)
  echo "$id $at ${state#*= }"
  case "$at" in
    "60,80 340x170") grep -q ABOVE <<<"$state" || fail "the pinned widget is not on top"; above=1 ;;
    "60,540 340x170") grep -q BELOW <<<"$state" || fail "the widget for below other windows is not below"; below=1 ;;
    "440,80 340x340"|"60,300 340x220"|"800,80 170x170"|"440,440 340x220")
      ! grep -qE 'ABOVE|BELOW' <<<"$state" || fail "a normal widget is on top or below" ;;
    *) fail "a widget is at $at, not where it was saved" ;;
  esac
  grep -q SKIP_TASKBAR <<<"$state" || fail "a widget is in the taskbar"
  picture=$pictures/widget-${at%% *}.png
  # A slow computer draws some widgets later than others.
  for _ in $(seq 60); do
    import -window "$id" "$picture"
    colours=$(identify -format %k "$picture")
    [ "$colours" -gt 20 ] && break
    sleep 0.5
  done
  [ "$colours" -gt 20 ] || fail "the widget at $at is blank"
done
[ "$above$below" = 11 ] || fail "no pinned widget, or none below"

# XWayland does not take a made-up pointer.
if command -v xdotool >/dev/null && [ -z "${WAYLAND_DISPLAY:-}" ]; then
  drag() { # from x y, by dx dy
    xdotool mousemove "$1" "$2" sleep 0.2 mousedown 1
    for i in 1 2 3 4 5 6 7 8; do xdotool mousemove $(($1 + $3 * i / 8)) $(($2 + $4 * i / 8)) sleep 0.1; done
    xdotool mouseup 1 sleep 0.3 mousemove_relative -- 1 1 sleep 0.2 mousemove_relative -- -1 -1 sleep 1
  }
  place() { for id in $(windows); do xwininfo -id "$id" | awk '/Absolute upper-left X/{x=$4} /Absolute upper-left Y/{y=$4} END{print x","y}'; done; }
  # Not `place | grep -q`: grep stops at the first match, and pipefail then
  # reports the cut-off place as a failure.
  at() { local places; places=$(place); grep -qx "$1" <<<"$places"; }
  # The first steps only start the drag: it ends 16 to 23 from the edge of the
  # screen, and up to 4 below the top of the month.
  drag 200 100 -50 4
  at 16,80 || fail "a dropped widget did not snap: $(place | xargs)"
  drag 880 200 40 40
  at 800,80 || fail "a locked widget moved: $(place | xargs)"
  echo "dragging: ok"

  xdotool mousemove 850 200 mousemove 150 100 click 1 sleep 0.5 key ctrl+Right key ctrl+Down sleep 1
  at 24,88 || fail "Ctrl and the arrow keys did not move a widget: $(place | xargs)"
  echo "moving by key: ok"
fi

# The app and its web processes, in MB. The budget is for five widgets; these are six.
budget=300
pids=$(ps -e -o pid=,ppid= | awk -v p="$pid" '{parent[$1]=$2} END{for (i in parent) {j=i; while (j && j!=p) j=parent[j]; if (j==p) print i}}')
memory=$(for p in $pids; do awk '/^Pss:/{print $2}' "/proc/$p/smaps_rollup" 2>/dev/null || true; done | awk '{s+=$1} END{printf "%d", s/1024}')
echo "memory: $memory MB"
[ "$memory" -le "$budget" ] || fail "the widgets use $memory MB, more than $budget"

for _ in $(seq 75); do grep -q 'GET /latest.json' "$home/release.log" && break; sleep 0.2; done
grep -q 'GET /latest.json' "$home/release.log" || fail "the app did not look for a newer version"

# Starting it again opens the widgets page in the running copy.
"$app" >>"$pictures/app.log" 2>&1
for _ in $(seq 50); do [ "$(windows | wc -l)" = 7 ] && break; sleep 0.2; done
[ "$(windows | wc -l)" = 7 ] || fail "a second start did not open the widgets page"
page=$(for id in $(windows); do grep -q 'Width: 860' <<<"$(xwininfo -id "$id")" && echo "$id"; done || true)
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
echo "desktop smoke test: ok"
