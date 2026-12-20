#!/usr/bin/env sh
# DSH Plugin Pack 双托管站点部署入口（macOS / Linux / Git Bash，支持绝对路径调用）
# 例: /path/to/dsh-plugin-pack/deploy-site.sh --target both --domain dsh.hongmaple.top --dry-run
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
exec node scripts/deploy-site.mjs "$@"
