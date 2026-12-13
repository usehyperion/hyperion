#!/usr/bin/env bash
#
# Captures a full-screen preview of Hyperion using a saved split layout.
#
#   scripts/preview.sh save        Remember the app's current layout as the preview layout
#   scripts/preview.sh [out.png]   Capture a preview (default: .github/assets/preview.png)
#
# Env: HYPERION_APP (default /Applications/Hyperion.app), PREVIEW_DELAY seconds to let chat fill
# (default 20). The terminal needs the Screen Recording permission for screencapture.

set -euo pipefail

app="${HYPERION_APP:-/Applications/Hyperion.app}"
delay="${PREVIEW_DELAY:-20}"
data="$HOME/Library/Application Support/com.hyperion.chat"
storage="$data/storage.json"
window_state="$data/.window-state.json"
preview_layout="$data/preview-layout.json"

# The app writes its stores and window state on exit, so it has to be closed before they're read
# or swapped out.
quit_app() {
	if pgrep -xq Hyperion; then
		osascript -e 'quit app "Hyperion"'
		while pgrep -xq Hyperion; do sleep 0.5; done
	fi
}

if [[ "${1:-}" == "save" ]]; then
	quit_app
	jq '.layout' "$storage" > "$preview_layout"
	echo "Saved preview layout to $preview_layout"
	exit
fi

if [[ ! -f "$preview_layout" ]]; then
	echo "No preview layout yet. Arrange the splits in the app, then run: $0 save" >&2
	exit 1
fi

out="${1:-$(dirname "$0")/../.github/assets/preview.png}"
backup="$(mktemp -d)"

restore() {
	quit_app
	cp "$backup/storage.json" "$storage"
	cp "$backup/.window-state.json" "$window_state"
	rm -rf "$backup"
}

quit_app
cp "$storage" "$window_state" "$backup/"
trap restore EXIT

jq --slurpfile layout "$preview_layout" '.layout = $layout[0]' "$backup/storage.json" > "$storage"
jq '.main.fullscreen = true' "$backup/.window-state.json" > "$window_state"

open -a "$app"
sleep "$delay"
screencapture -x "$out"
echo "Saved preview to $out"
