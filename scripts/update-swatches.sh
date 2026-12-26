#!/usr/bin/env bash
# Redraws every style card picture in one go (#582): runs scripts/style-swatches.mjs
# for all preset styles against the dev server, starting (and then stopping) one if
# none is running.
#
# Usage, from anywhere in the repo:
#
#   pnpm swatches:update --text-model <id> --image-model <id> [--style <id>]...
#
# The key is OPENAI_API_KEY, or VITE_OPENAI_API_KEY from .env when that is unset.
# Any arguments are passed to style-swatches.mjs (see its usage).
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -z "${OPENAI_API_KEY:-}" ]] && [[ -f .env ]]; then
	# Read only the one variable; .env isn't sourced, so nothing else in it runs.
	OPENAI_API_KEY=$(grep -E '^VITE_OPENAI_API_KEY=' .env | tail -1 | cut -d= -f2- | tr -d "\"'")
	export OPENAI_API_KEY
fi
if [[ -z "${OPENAI_API_KEY:-}" ]]; then
	echo "Set OPENAI_API_KEY, or VITE_OPENAI_API_KEY in .env, then run this again." >&2
	exit 1
fi

# Vite allows one dev server per project, so a running one is used as it is.
url=http://localhost:5173
if curl -s -o /dev/null "$url/"; then
	echo "Using the dev server at $url."
else
	log=$(mktemp)
	pnpm exec vite dev --port 5173 --strictPort >"$log" 2>&1 &
	server=$!
	trap 'kill "$server" 2>/dev/null || true; rm -f "$log"' EXIT

	echo "Starting the dev server…"
	until curl -s -o /dev/null "$url/"; do
		if ! kill -0 "$server" 2>/dev/null; then
			echo "The dev server stopped:" >&2
			cat "$log" >&2
			exit 1
		fi
		sleep 1
	done
fi

node scripts/style-swatches.mjs --base-url "$url" "$@"
echo "Look at the pictures in static/styles/, then commit them."
