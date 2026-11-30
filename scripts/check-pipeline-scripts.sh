#!/usr/bin/env bash
# Runs the checks of Tusch's own pipeline scripts (`pnpm run check:agent-fixtures`,
# a CI step); the shared pipeline's scripts are checked in peppeli. There is no E2E
# layer for them, so each script has a check that runs it against shims or
# generated fixture trees. All of them run even when one fails, so one CI run shows
# every problem.
set -uo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root" || exit 1
failed=0

run() {
	if ! "$@"; then
		echo "FAIL: $*"
		failed=1
	fi
}

run pnpm exec peppeli config check
run bash scripts/check-screenshot-script.sh
run bash scripts/check-container-fixtures.sh

exit $failed
