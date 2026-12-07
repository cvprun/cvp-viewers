#!/usr/bin/env bash
set -euo pipefail

npm ci
npm run build
echo "built $(ls dist | wc -l) files"
