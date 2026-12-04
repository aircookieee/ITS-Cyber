#!/usr/bin/env sh
# Copies the site and its Docker setup to the server and (re)starts it there.
#
#   ./deploy.sh [ssh-host] [remote-dir]      defaults: aurora-claude, its-tools
set -eu
host=${1:-aurora-claude}
dir=${2:-its-tools}
cd "$(dirname "$0")"
tar -czf - Dockerfile nginx.conf headers.conf compose.yaml .dockerignore site |
  ssh "$host" "mkdir -p '$dir' && cd '$dir' && rm -rf site && tar -xzf - && docker compose up -d --build --remove-orphans && docker compose ps"
