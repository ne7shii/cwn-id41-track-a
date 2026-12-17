#!/bin/sh
# NFR-07 / V1: fresh start in mock mode, then poll /api/health until it returns 200 (limit 600 s).
#   sh scripts/fresh-up.sh            # cp .env.example .env && docker compose up -d --build
#   NO_CACHE=1 sh scripts/fresh-up.sh # remove volumes/images and rebuild without the layer cache first
set -eu
cd "$(dirname "$0")/.."
t0=$(date +%s)
if [ "${NO_CACHE:-0}" = 1 ]; then
  docker compose down -v --rmi local --remove-orphans >/dev/null 2>&1 || true
  t0=$(date +%s)
  cp .env.example .env
  docker compose build --no-cache
  docker compose up -d
else
  cp .env.example .env
  docker compose up -d --build
fi
code=000
while [ $(( $(date +%s) - t0 )) -lt 600 ]; do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3430/api/health || true)
  [ "$code" = 200 ] && break
  sleep 2
done
echo "health=$code after $(( $(date +%s) - t0 ))s"
[ "$code" = 200 ]
