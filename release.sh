#!/usr/bin/env sh
# DSH Plugin Pack 一键双轨发版与纯 GitHub 离线分发入口（macOS / Linux / Git Bash）
# 例: ./release.sh --mode split | --mode github | --mode npm-only | --mode pack
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
exec node scripts/release.mjs "$@"
