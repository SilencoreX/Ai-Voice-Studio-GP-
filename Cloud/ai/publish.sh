#!/usr/bin/env bash
# publish.sh KIND FILE STATUS
# Puts the finished file and a small meta.json on its own branch (renders-reel or renders-voice).
# The SilencoreX app reads that branch, matches the request id (rid) and downloads the result.
set -e
KIND=$1; FILE=$2; STATUS=$3
SRC=ai/say.json; [ "$KIND" = reel ] && SRC=ai/reel.json
RID=$(python3 -c "import json;print(json.load(open('$SRC')).get('rid',''))" 2>/dev/null || true)
DIR=$(mktemp -d); RES=failed
if [ "$STATUS" = success ] && [ -f "$FILE" ]; then
  cp "$FILE" "$DIR/"; RES=done
  [ "$KIND" = voice ] && [ -f voice.json ] && cp voice.json "$DIR/"
fi
printf '{"rid":"%s","kind":"%s","status":"%s","file":"%s","run":"%s","time":"%s"}\n' "$RID" "$KIND" "$RES" "$(basename "$FILE")" "${GITHUB_RUN_ID:-0}" "$(date -u +%FT%TZ)" > "$DIR/meta.json"
cd "$DIR"
git init -q -b "renders-$KIND"
git config user.name silencorex-bot; git config user.email bot@users.noreply.github.com
git add .; git commit -qm "$KIND $RID"
git push -qf "${PUSH_URL:-https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git}" "renders-$KIND"
echo "published $KIND $RES"
