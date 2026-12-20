#!/usr/bin/env bash
# Upload the browser extension zip to the Chrome Web Store and submit it:
#   scripts/cws-upload.sh ZIP        upload, wait for processing, publish
#   scripts/cws-upload.sh --check    only get a token and read the item status
# Reads CWS_SERVICE_ACCOUNT (the service account's JSON key), CWS_PUBLISHER_ID
# and CWS_EXTENSION_ID from the environment. Uses the v2 API.
set -euo pipefail
API=https://chromewebstore.googleapis.com
SCOPE=https://www.googleapis.com/auth/chromewebstore
TOKEN_URL=https://oauth2.googleapis.com/token
check=""
if [ "${1:-}" = --check ]; then check=1; shift; fi
: "${CWS_SERVICE_ACCOUNT:?CWS_SERVICE_ACCOUNT is not set}"
: "${CWS_PUBLISHER_ID:?CWS_PUBLISHER_ID is not set}" "${CWS_EXTENSION_ID:?CWS_EXTENSION_ID is not set}"
[[ "$CWS_EXTENSION_ID" =~ ^[a-p]{32}$ ]] || { echo "CWS_EXTENSION_ID must be the 32-letter item id" >&2; exit 2; }
[[ "$CWS_PUBLISHER_ID" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "CWS_PUBLISHER_ID looks wrong" >&2; exit 2; }
item="publishers/$CWS_PUBLISHER_ID/items/$CWS_EXTENSION_ID"

work="$(mktemp -d)"
trap 'command rm -rf "$work"' EXIT
b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }

# Service account sign-in: a JWT signed with the key, exchanged for a token.
email="$(jq -r '.client_email // empty' <<<"$CWS_SERVICE_ACCOUNT")"
[ -n "$email" ] || { echo "CWS_SERVICE_ACCOUNT is not a service account JSON key" >&2; exit 2; }
jq -r '.private_key' <<<"$CWS_SERVICE_ACCOUNT" > "$work/key.pem"
now="$(date +%s)"
header="$(printf '{"alg":"RS256","typ":"JWT"}' | b64url)"
claims="$(jq -cn --arg iss "$email" --arg scope "$SCOPE" --arg aud "$TOKEN_URL" --argjson iat "$now" \
  '{iss: $iss, scope: $scope, aud: $aud, iat: $iat, exp: ($iat + 3600)}' | b64url)"
signature="$(printf '%s.%s' "$header" "$claims" | openssl dgst -sha256 -sign "$work/key.pem" -binary | b64url)"
login="$(curl -sS --data-urlencode 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer' \
  --data-urlencode "assertion=$header.$claims.$signature" "$TOKEN_URL")"
token="$(jq -r '.access_token // empty' <<<"$login")"
if [ -z "$token" ]; then
  echo "Google sign-in failed: $(jq -r '.error_description // .error // .' <<<"$login" 2>/dev/null || echo "$login")" >&2
  exit 1
fi
echo "Signed in to Google as $email"

# call METHOD PATH [curl args...]: prints the reply, fails on HTTP errors.
call() {
  local method="$1" path="$2"; shift 2
  local status
  status="$(curl -sS -o "$work/reply" -w '%{http_code}' -X "$method" \
    -H "Authorization: Bearer $token" "$@" "$API/$path")"
  if [ "$status" -ge 300 ]; then
    echo "Chrome Web Store refused $method $path (HTTP $status):" >&2
    jq -r '.error.message // .' "$work/reply" >&2 2>/dev/null || cat "$work/reply" >&2
    exit 1
  fi
  cat "$work/reply"
}

status="$(call GET "v2/$item:fetchStatus")"
echo "Item $CWS_EXTENSION_ID: published $(jq -r '.publishedItemRevisionStatus.distributionChannels[0].crxVersion // "nothing yet"' <<<"$status"), submitted $(jq -r '.submittedItemRevisionStatus.state // "nothing"' <<<"$status")"
if [ "$(jq -r '.takenDown // false' <<<"$status")" = true ]; then
  echo "The item is taken down: see the Developer Dashboard." >&2; exit 1
fi
[ -z "$check" ] || exit 0

zip="${1:?usage: scripts/cws-upload.sh [--check] ZIP}"
[ -f "$zip" ] || { echo "no such file: $zip" >&2; exit 2; }
reply="$(call POST "upload/v2/$item:upload" -H 'Content-Type: application/zip' --data-binary "@$zip")"
state="$(jq -r '.uploadState // empty' <<<"$reply")"
for _ in $(seq 30); do
  case "$state" in
    IN_PROGRESS|UPLOAD_IN_PROGRESS) ;;
    *) break ;;
  esac
  sleep 10
  state="$(call GET "v2/$item:fetchStatus" | jq -r '.lastAsyncUploadState // empty')"
done
if [ "$state" != SUCCEEDED ]; then
  echo "The upload did not go through (state ${state:-unknown}): $reply" >&2
  exit 1
fi
echo "Uploaded $(basename "$zip") as version $(jq -r '.crxVersion // "?"' <<<"$reply")"

reply="$(call POST "v2/$item:publish" -H 'Content-Type: application/json' -d '{"publishType":"DEFAULT_PUBLISH"}')"
jq -r '.warningInfo.warnings[]? | "warning: \(.reason): \(.description)"' <<<"$reply"
echo "Submitted: $(jq -r '.state // "?"' <<<"$reply"). It goes live after Google's review."
