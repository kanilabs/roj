#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Upload the browser extension zip to Firefox Add-ons (addons.mozilla.org):
#   scripts/amo-upload.sh ZIP        upload, wait for validation, submit, then
#                                    bring the listing's text and pictures up to date
#   scripts/amo-upload.sh --check    only sign in and read the newest version
# Reads AMO_API_KEY and AMO_API_SECRET from the environment. Uses the v5 API.
# A version that is already there is left alone; its listing is still updated.
set -euo pipefail
API="${AMO_API:-https://addons.mozilla.org/api/v5}"
ADDON=roj@0xdolan.github.io
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
check=""
if [ "${1:-}" = --check ]; then check=1; shift; fi
: "${AMO_API_KEY:?AMO_API_KEY is not set}" "${AMO_API_SECRET:?AMO_API_SECRET is not set}"
zip="${1:-}"
if [ -z "$check" ]; then
  [ -n "$zip" ] || { echo "usage: scripts/amo-upload.sh [--check] ZIP" >&2; exit 2; }
  [ -f "$zip" ] || { echo "no such file: $zip" >&2; exit 2; }
  version="$(unzip -p "$zip" manifest.json | jq -r '.version')"
  id="$(unzip -p "$zip" manifest.json | jq -r '.browser_specific_settings.gecko.id // empty')"
  [ "$id" = "$ADDON" ] || { echo "$zip is not the Firefox package of $ADDON" >&2; exit 2; }
fi

work="$(mktemp -d)"
trap 'command rm -rf "$work"' EXIT

# Every request carries its own short-lived token, signed with the secret.
token() {
  python3 - <<'PY'
import base64, hashlib, hmac, json, os, time, uuid
b64 = lambda data: base64.urlsafe_b64encode(data).rstrip(b"=")
now = int(time.time())
claims = {"iss": os.environ["AMO_API_KEY"], "jti": str(uuid.uuid4()), "iat": now, "exp": now + 240}
body = b".".join(b64(json.dumps(part).encode()) for part in ({"alg": "HS256", "typ": "JWT"}, claims))
sign = hmac.new(os.environ["AMO_API_SECRET"].encode(), body, hashlib.sha256).digest()
print((body + b"." + b64(sign)).decode())
PY
}

# call METHOD PATH [curl args...]: prints the reply, fails on HTTP errors.
call() {
  local method="$1" path="$2"; shift 2
  local jwt status
  jwt="$(token)" || return 1
  status="$(curl -sS --max-time 180 -o "$work/reply" -w '%{http_code}' -X "$method" \
    -H "Authorization: JWT $jwt" "$@" "$API/$path")" || return 1
  if [ "$status" -ge 300 ]; then
    echo "Firefox Add-ons refused $method $path (HTTP $status):" >&2
    jq . "$work/reply" >&2 2>/dev/null || cat "$work/reply" >&2
    return 1
  fi
  cat "$work/reply"
}

# The author's view also lists versions that wait for review.
versions="$(call GET "addons/addon/$ADDON/versions/?filter=all_with_unlisted&page_size=50")"
echo "Newest version on Firefox Add-ons: $(jq -r '.results[0] | if . then "\(.version) (\(.file.status))" else "none" end' <<<"$versions")"
[ -z "$check" ] || exit 0
if jq -e --arg v "$version" 'any(.results[]; .version == $v)' <<<"$versions" >/dev/null; then
  echo "$version is already there: nothing to upload."
else
  reply="$(call POST addons/upload/ -F "upload=@$zip" -F channel=listed)"
  uuid="$(jq -r '.uuid' <<<"$reply")"
  for _ in $(seq 60); do
    [ "$(jq -r '.processed' <<<"$reply")" != true ] || break
    sleep "${AMO_WAIT:-10}"
    reply="$(call GET "addons/upload/$uuid/")"
  done
  if [ "$(jq -r '.processed and .valid' <<<"$reply")" != true ]; then
    echo "The upload did not pass validation (processed: $(jq -r '.processed' <<<"$reply")):" >&2
    jq -r '.validation.messages[]? | select(.type == "error") | "\(.file // "package"): \(.message)"' <<<"$reply" >&2
    exit 1
  fi
  echo "Uploaded $(basename "$zip"): it passed validation"

  # The license and the listing carry over from the version before.
  reply="$(call POST "addons/addon/$ADDON/versions/" -H 'Content-Type: application/json' \
    -d "$(jq -cn --arg upload "$uuid" '{upload: $upload}')")"
  echo "Submitted $(jq -r '.version' <<<"$reply") ($(jq -r '.file.status' <<<"$reply")). Users get it once Mozilla publishes it."
fi

# The listing: text from browser/listing.txt, summary from the package.
summary="$(unzip -p "$zip" manifest.json | jq -r '.description')"
listing="$(call GET "addons/addon/$ADDON/")"
call PATCH "addons/addon/$ADDON/" -H 'Content-Type: application/json' -d "$(jq -n \
  --arg lang "$(jq -r '.default_locale' <<<"$listing")" --arg summary "$summary" \
  --rawfile description "$ROOT/browser/listing.txt" '{
    summary: {($lang): $summary},
    description: {($lang): ($description | rtrimstr("\n"))},
    homepage: {($lang): "https://kanilabs.github.io/roj/"},
    support_url: {($lang): "https://github.com/kanilabs/roj/issues"}
  }')" >/dev/null
echo "Updated the listing's text and links"

# The new pictures go up before the old ones are removed.
position=0
for image in "$ROOT"/docs/images/browser/store-[0-9]*.png; do
  call POST "addons/addon/$ADDON/previews/" -F "image=@$image" -F "position=$position" >/dev/null
  position=$((position + 1))
done
for old in $(jq -r '.previews[]?.id' <<<"$listing"); do
  call DELETE "addons/addon/$ADDON/previews/$old/" >/dev/null
done
echo "Updated the listing's $position pictures"
