#!/usr/bin/env bash
# Deploy this checkout to armada staging, http://178.128.93.203:8083 (docs/STAGING.md). Run from the repo root on main,
# with Node 22+ on PATH: the server's Node 18 can't build, so the front end is built here and copied with the code.
# Never touches the server's .env, storage or database contents (it only creates storage's folders on a new server, which
# rsync skips); migrations run forward only.
set -euo pipefail
# deploy-production.sh runs this same script with HOST, DIR, URL and KEY set
HOST=${HOST:-root@178.128.93.203}
DIR=${DIR:-/var/www/armada_staging}
URL=${URL:-http://armada.178.128.93.203.sslip.io:8083}
SSH=(ssh -o IdentitiesOnly=yes -i "${KEY:-$HOME/.ssh/ssh_ucp_adit}")

[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Commit or stash your changes first: staging gets the files as they are."; exit 1; }
npm run build
rsync -az --delete -e "${SSH[*]}" \
  --exclude=/.git/ --exclude=/node_modules/ --exclude=/vendor/ --exclude=/.env --exclude=/storage/ --exclude='/bootstrap/cache/*' \
  --exclude='/database/*.sqlite' --exclude=/design/ --exclude=/mock/ --exclude=/tests/ --exclude=/.claude/ --exclude=/public/hot \
  ./ "$HOST:$DIR/"
"${SSH[@]}" "$HOST" "set -e; cd $DIR
  [ -f .env ] || { echo 'No $DIR/.env: write it first (docs/PRODUCTION.md, section 2).'; exit 1; }
  mkdir -p storage/app/private storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs
  composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --quiet
  php artisan migrate --force
  php artisan optimize
  chown -R www-data:www-data storage bootstrap/cache"
echo "Deployed $(git rev-parse --short HEAD) to $URL"
