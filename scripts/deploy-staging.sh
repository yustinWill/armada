#!/usr/bin/env bash
# Deploy this checkout to armada staging, http://178.128.93.203:8083 (docs/STAGING.md). Run from the repo root on main,
# with Node 22+ on PATH: the server's Node 18 can't build, so the front end is built here and copied with the code.
# Never touches the server's .env, storage or database contents; migrations run forward only.
set -euo pipefail
HOST=root@178.128.93.203
DIR=/var/www/armada_staging
SSH=(ssh -o IdentitiesOnly=yes -i "$HOME/.ssh/ssh_ucp_adit")

[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Commit or stash your changes first: staging gets the files as they are."; exit 1; }
npm run build
rsync -az --delete -e "${SSH[*]}" \
  --exclude=/.git/ --exclude=/node_modules/ --exclude=/vendor/ --exclude=/.env --exclude=/storage/ --exclude='/bootstrap/cache/*' \
  --exclude='/database/*.sqlite' --exclude=/design/ --exclude=/mock/ --exclude=/tests/ --exclude=/.claude/ --exclude=/public/hot \
  ./ "$HOST:$DIR/"
"${SSH[@]}" "$HOST" "set -e; cd $DIR
  composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --quiet
  php artisan migrate --force
  php artisan optimize
  chown -R www-data:www-data storage bootstrap/cache"
echo "Deployed $(git rev-parse --short HEAD) to http://178.128.93.203:8083"
