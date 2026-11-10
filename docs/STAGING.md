# armada staging

http://armada.178.128.93.203.sslip.io:8083 (the same server by name; opened by bare IP, riyo's tabs on :8080 replace armada's `XSRF-TOKEN` cookie and saves fail with 419), on the shared riyo/ucp staging droplet (2 GB RAM; see the riyo notes before adding load).
armada gets its own VPS for production (spec §8).

- **Code:** `/var/www/armada_staging`, copied by `scripts/deploy-staging.sh` (the repo has no remote; the server's Node 18
  can't build, so the front end is built locally). Deploy = run the script from the repo root on a clean `main`.
- **PHP 8.3** (php8.3-fpm, shared with riyo/ucp): `composer.json` pins `platform.php` 8.3.6, so the lock keeps Symfony 7.4.
- **Database:** MySQL 8, database `armada_staging`, user `armada_app@localhost` (this MySQL maps 127.0.0.1 to localhost),
  rights on that database only. The password is in the server's `.env` only. riyo's DB user can create users but not
  grant, and the MySQL root password is unknown: grants go through Ubuntu's maintenance login,
  `mysql --defaults-file=/etc/mysql/debian.cnf -e "…"` (never open that file).
- **Scheduler:** a line in www-data's crontab, beside riyo's (`crontab -u www-data -l`), since 2026-11-08: the nightly `backup:db` at 01:30 WIB into `storage/app/backups`. No Discord webhook on staging yet, so a failed backup only shows in `storage/logs/backup.log` and a crash only in `storage/logs/laravel.log`. Setting `DISCORD_WEBHOOK_URL` (then `php artisan config:cache`) sends both there (`App\Support\CrashAlert`).
- **Discord (user, 2026-11-11):** four channels per server, one key each: `DISCORD_WEBHOOK_URL` (server: crashes, backups) and `DISCORD_KANTIN_`, `DISCORD_WORKSHOP_`, `DISCORD_HAULING_WEBHOOK_URL` (`App\Support\Feed`; outside production each message starts with the server's name, e.g. `[staging]`). The URLs live only in the server's `.env` and in `~/.config/armada/discord-staging.env` (0600) on the user's Mac, which installs them without showing them:
  ```bash
  ssh -o IdentitiesOnly=yes -i ~/.ssh/ssh_ucp_adit root@178.128.93.203 "cd /var/www/armada_staging && cp -p .env .env.bak-webhooks && sed -i -E '/^DISCORD_(KANTIN_|WORKSHOP_|HAULING_)?WEBHOOK_URL=/d' .env && cat >> .env && php artisan config:cache" < ~/.config/armada/discord-staging.env
  ```
  The old lines are deleted first because Laravel keeps a key's first value and ignores a repeat.
- **nginx:** site `armada-staging` on :8083, `php8.3-fpm-armada.sock`; session cookie `armada_staging_session`. Text compressed and `/build/assets/` cached a year, in that site only (added 2026-11-09, as in PRODUCTION.md step 5; the file before it: `/root/armada-staging.nginx.bak-20261109`).
- **Logins:** the seeded logins (`owner@`, `akuntan@`, `hauling@`, `bengkel@`, `kantin@`, `admin.hauling@`, `kasir@`,
  all `@armada.test`) share one generated password, kept on the user's Mac in `~/.config/armada/staging-logins`, not here.
- **Reseeding** wipes staging's data: `php artisan migrate:fresh --seed --force` (about 45 s), then give the logins the
  saved password again: pipe `App\Models\User::query()->update(['password' => Hash::make('<from staging-logins>')]);`
  into `php artisan tinker` over ssh (stdin, never the command line), then `chown -R www-data:www-data storage bootstrap/cache`.
- **Check every page on MySQL** (read-only): pipe a script like `tests/Feature/Ui/AllPagesTest` into `php artisan tinker`
  that renders each GET page through the HTTP kernel as the owner (112 pages passed on 2026-10-30). In tinker, no line may
  start with `?` or `:` (PsySH reads them as commands).
- **Remove:** delete armada's line from www-data's crontab, delete the nginx site + its sites-enabled link and reload nginx, `DROP DATABASE armada_staging`,
  `DROP USER 'armada_app'@'127.0.0.1'`, `rm -r /var/www/armada_staging`.
