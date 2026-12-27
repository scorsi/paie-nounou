#!/usr/bin/env bash
# Reconstruit dist/ puis en fait une archive : paie-nounou-AAAA-MM-JJ.tar.gz
set -euo pipefail
cd "$(dirname "$0")"

npm run build

archive="paie-nounou-$(date +%F).tar.gz"
tar -czf "$archive" -C dist .
echo "$archive :"
tar -tzvf "$archive"
