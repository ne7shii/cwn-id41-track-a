#!/bin/sh
# V17: switch BUG_MODE in .env and rebuild.  sh scripts/bug-mode.sh 1  |  sh scripts/bug-mode.sh 0
set -eu
cd "$(dirname "$0")/.."
v=${1:?usage: bug-mode.sh 0|1}
[ -f .env ] || cp .env.example .env
sed -i "s/^BUG_MODE=.*/BUG_MODE=$v/" .env
docker compose up -d --build
i=0; until [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3430/api/health)" = 200 ]; do i=$((i+1)); [ $i -gt 150 ] && exit 1; sleep 2; done
echo "BUG_MODE=$(docker compose exec -T web printenv BUG_MODE) health=200"
