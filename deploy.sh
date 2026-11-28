#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
bun run type-check
bun run build
cp dist/index.html /opt/homebrew/etc/static/management.html
echo "Deployed custom CPAMC to /opt/homebrew/etc/static/management.html ($(du -h /opt/homebrew/etc/static/management.html | awk '{print $1}'))"
