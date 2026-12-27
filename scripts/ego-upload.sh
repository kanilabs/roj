#!/usr/bin/env bash
# Upload the extension zip to extensions.gnome.org:
#   scripts/ego-upload.sh ZIP        log in, upload, print the site's reply
#   scripts/ego-upload.sh --check    only log in
#   scripts/ego-upload.sh --replace ZIP
# GNOME rejects a version still waiting for review as soon as a newer one is
# uploaded, and the new one starts again at the end of the queue. So nothing is
# uploaded while a version waits, unless --replace says to give up its place.
# Reads EGO_USERNAME and EGO_PASSWORD from the environment.
set -euo pipefail
API=https://extensions.gnome.org/api/v1
check="" replace=""
case "${1:-}" in
  --check) check=1; shift ;;
  --replace) replace=1; shift ;;
esac

# The version of extension $1 that waits for review, if any (status 0 is
# "Unreviewed" in the API's schema). Fails when the site gives no clear answer.
waiting_version() {
  local url="$API/extensions/$1/versions/?page_size=100" page
  while [ -n "$url" ]; do
    page="$(curl -sS --fail --max-time 60 --retry 3 "$url")" || return 1
    jq -er '.results | type == "array"' <<<"$page" >/dev/null || return 1
    jq -r '.results[] | select(.status == 0) | .version_name // .version' <<<"$page" || return 1
    url="$(jq -r '.next // empty' <<<"$page")" || return 1
  done
}

: "${EGO_USERNAME:?EGO_USERNAME is not set}" "${EGO_PASSWORD:?EGO_PASSWORD is not set}"

login="$(jq -n --arg u "$EGO_USERNAME" --arg p "$EGO_PASSWORD" '{login: $u, password: $p}' \
  | curl -sS -H 'Content-Type: application/json' -d @- "$API/accounts/login/")"
# The token comes either as a string or as {"token": ..., "expiry": ...}.
token="$(jq -r '.token | if type == "object" then .token else . end // empty' <<<"$login")"
if [ -z "$token" ]; then
  echo "extensions.gnome.org login failed: $(jq -r '.detail // .' <<<"$login" 2>/dev/null || echo "$login")" >&2
  exit 1
fi
echo "Logged in to extensions.gnome.org as $EGO_USERNAME"
[ -z "$check" ] || exit 0

zip="${1:?usage: scripts/ego-upload.sh [--check | --replace] ZIP}"
[ -f "$zip" ] || { echo "no such file: $zip" >&2; exit 2; }
if [ -z "$replace" ]; then
  uuid="$(unzip -p "$zip" metadata.json | jq -er .uuid)"
  waiting="$(waiting_version "$uuid")" \
    || { echo "could not tell whether a version is waiting for review: not uploading" >&2; exit 1; }
  if [ -n "$waiting" ]; then
    echo "::warning::Not uploaded to extensions.gnome.org: $waiting is still waiting for review and would be rejected. Upload this one after the review (RELEASING.md)."
    exit 0
  fi
fi
reply="$(mktemp)"
status="$(curl -sS -o "$reply" -w '%{http_code}' -H "Authorization: Token $token" \
  -F "source=@$zip;type=application/zip;filename=extension.zip" \
  -F shell_license_compliant=true -F tos_compliant=true "$API/extensions")"
cat "$reply"; echo
command rm -f "$reply"
if [ "$status" -ge 300 ]; then
  echo "extensions.gnome.org refused the upload (HTTP $status)" >&2
  exit 1
fi
echo "Uploaded $(basename "$zip"). It goes live after GNOME's review."
