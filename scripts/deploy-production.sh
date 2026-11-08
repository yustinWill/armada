#!/usr/bin/env bash
# Deploy this checkout to production (docs/PRODUCTION.md): the staging script with production's server.
# Fill these in once the VPS and subdomain exist; until then it refuses to run.
set -euo pipefail
export HOST=${HOST:-root@SERVER_IP} DIR=${DIR:-/var/www/armada} URL=${URL:-https://SUBDOMAIN} KEY=${KEY:-$HOME/.ssh/armada_prod}
[[ $HOST != *SERVER_IP* && $URL != *SUBDOMAIN* ]] || { echo "Set HOST and URL in scripts/deploy-production.sh first (docs/PRODUCTION.md)."; exit 1; }
exec "$(dirname "$0")/deploy-staging.sh"
