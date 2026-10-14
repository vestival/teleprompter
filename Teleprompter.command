#!/bin/zsh
# Double-click launcher: starts the daemon if needed and opens the prompter.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
exec /usr/bin/env node bin/teleprompter.js start --open
