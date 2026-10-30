# armada staging

http://178.128.93.203:8083, on the shared riyo/ucp staging droplet (2 GB RAM; see the riyo notes before adding load).
armada gets its own VPS for production (spec §8).

- **Code:** `/var/www/armada_staging`, copied by `scripts/deploy-staging.sh` (the repo has no remote; the server's Node 18
  can't build, so the front end is built locally). Deploy = run the script from the repo root on a clean `main`.
- **PHP 8.3** (php8.3-fpm, shared with riyo/ucp): `composer.json` pins `platform.php` 8.3.6, so the lock keeps Symfony 7.4.
- **Database:** MySQL 8, database `armada_staging`, user `armada_app@127.0.0.1` (only that database). The password is
  in the server's `.env` only.
- **nginx:** site `armada-staging` on :8083, `php8.3-fpm.sock`; session cookie `armada_staging_session`.
- **Logins:** the seeded logins (`owner@`, `akuntan@`, `hauling@`, `bengkel@`, `kantin@`, `admin.hauling@`, `kasir@`,
  all `@armada.test`) share one generated password, kept on the user's Mac in `~/.config/armada/staging-logins`, not here.
- **Reseeding** wipes staging's data: `php artisan migrate:fresh --seed --force`, then reset the passwords (see the
  script's history in this doc's commit) and `chown -R www-data:www-data storage bootstrap/cache`.
- **Remove:** delete the nginx site + its sites-enabled link and reload nginx, `DROP DATABASE armada_staging`,
  `DROP USER 'armada_app'@'127.0.0.1'`, `rm -r /var/www/armada_staging`.
