#!/bin/sh
set -eu
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Node.js is required to manage the web UI." >&2; exit 1; }
exec node scripts/macos.mjs uninstall "$@"
