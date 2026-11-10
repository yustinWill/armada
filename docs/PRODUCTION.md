# armada production

Its own small VPS (spec §8): own MySQL 8, never shared with riyo or ucp, on a subdomain of its own (user, 2026-11-08;
see go-live step 6 in [golive/LARK_BENGKEL_KANTIN.md](golive/LARK_BENGKEL_KANTIN.md) for why a port is not enough).
Staging is the model: [STAGING.md](STAGING.md). Nothing here exists yet; what is waiting is marked **(you)**.

## 1. Server (once)

1. **(you)** A VPS, Ubuntu 24.04, 1–2 GB RAM, in Singapore or Jakarta. Add an SSH key for root and save it as
   `~/.ssh/armada_prod` on the Mac that deploys.
2. **(you)** DNS: an `A` record from the subdomain to the VPS address.
3. Packages, as on staging (PHP 8.3: `composer.json` pins `platform.php` 8.3.6):
   ```bash
   apt update && apt install -y nginx mysql-server php8.3-fpm php8.3-mysql php8.3-mbstring php8.3-xml php8.3-curl php8.3-zip php8.3-gd php8.3-bcmath php8.3-intl composer certbot python3-certbot-nginx
   ```
4. Database and its own user, rights on that database only. The password goes in the server's `.env` only:
   ```sql
   CREATE DATABASE armada CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'armada_app'@'localhost' IDENTIFIED BY '<generated>';
   GRANT ALL ON armada.* TO 'armada_app'@'localhost';
   ```
5. nginx site `/etc/nginx/sites-available/armada`, linked into `sites-enabled`, then `certbot --nginx -d <subdomain>`
   (it adds the HTTPS server and the redirect):
   ```nginx
   server {
       listen 80;
       server_name <subdomain>;
       root /var/www/armada/public;
       index index.php;
       client_max_body_size 50M;
       # Ubuntu's nginx.conf compresses HTML only; build files are renamed every build, so cache them a year
       gzip on;
       gzip_vary on;
       gzip_comp_level 5;
       gzip_min_length 1024;
       gzip_types text/css application/javascript application/json image/svg+xml text/plain;
       location /build/assets/ { expires 1y; add_header Cache-Control "public, immutable"; try_files $uri =404; }
       location / { try_files $uri $uri/ /index.php?$query_string; }
       location ~ \.php$ { include snippets/fastcgi-php.conf; fastcgi_pass unix:/run/php/php8.3-fpm.sock; }
       location ~ /\.(?!well-known) { deny all; }
   }
   ```
   Without the gzip lines a phone on slow 4G took 7.5 s and 1.16 MB for the first Dasbor; with them 3.7 s and 402 KB
   (staging, 2026-11-09). Check: `curl -sI -H 'Accept-Encoding: gzip' https://<subdomain>/build/assets/<app-*.js>`
   shows `Content-Encoding: gzip` and `Cache-Control: public, immutable`.
6. Scheduler (daily `backup:db` at 01:30 WIB, [BACKUP.md](BACKUP.md)) as the web user, `crontab -u www-data -e`:
   `* * * * * cd /var/www/armada && php artisan schedule:run >> /dev/null 2>&1`. Not root's crontab: run as root it
   leaves dumps and compiled views in `storage/` that www-data can't replace, and pages fail after the next deploy.
7. Off-server copy: the staging server pulls each night's dump and alerts production's channel when one is missing ([BACKUP.md](BACKUP.md), setup step 3).

## 2. `.env` **(you)** — differs from staging in these

Write it before the first deploy (the deploy refuses to run without it), as root on the server:
`mkdir -p /var/www/armada`, then `/var/www/armada/.env` with the keys below, then
`chown www-data:www-data /var/www/armada/.env && chmod 640 /var/www/armada/.env`.

| Key | Value |
|---|---|
| `APP_ENV` / `APP_DEBUG` | `production` / `false` |
| `APP_URL` | `https://<subdomain>` |
| `APP_KEY` | new, generated on the server: `echo base64:$(openssl rand -base64 32)` (artisan isn't there before the first deploy) |
| `DEV_LOGIN` | `false` (or absent): staging lets anyone in without a password. With `APP_ENV=production` the app ignores it anyway (`config/app.php`) |
| `SESSION_LIFETIME` | `720`, so a Kasir page open through a shift doesn't sign out |
| `SESSION_SECURE_COOKIE` | `true` (HTTPS only) |
| `DB_*` | `mysql`, `127.0.0.1`, `armada`, `armada_app`, the generated password |
| `DISCORD_WEBHOOK_URL` | the channel for failed backups and crashes (`App\Support\CrashAlert`: page, user and error, never form fields; the same crash once per 10 minutes) |
| `DISCORD_KANTIN_WEBHOOK_URL`, `DISCORD_WORKSHOP_WEBHOOK_URL`, `DISCORD_HAULING_WEBHOOK_URL` | the business channels (`App\Support\Feed`): Kantin day summary at 00:05 WITA and each cancelled nota; Bengkel vehicle in, finished work order, payment and day summary; Hauling trip berangkat, tiba, batal and fuel over tolerance. A key left empty sends nothing. The production set is kept on the deploying Mac in `~/.config/armada/discord-prod.env` (0600); install it as for staging (STAGING.md) |

After any `.env` change: `php artisan optimize` (config is cached).

## 3. First deploy and go-live

1. Set `HOST` and `URL` in `scripts/deploy-production.sh`, then run it from a clean `main` (it builds the front end
   here, copies the code, creates `storage/`'s folders, runs `composer install`, `migrate --force`, `optimize`).
2. Go-live load: [golive/LARK_BENGKEL_KANTIN.md](golive/LARK_BENGKEL_KANTIN.md), "Go-live order", on this server.
3. Check: the page check (STAGING.md, "Check every page") against production, then sign in with each role once.

## Dry run (2026-11-09)

Sections 1–3 followed on a clean Ubuntu 24.04 container (MySQL 8.0.46, PHP 8.3.6, nginx 1.24), without certbot.
It found three gaps, fixed above: no `.env` before the first deploy (migrate fell back to SQLite), `key:generate` before
artisan exists, and no `storage/` folders (rsync skips them; `optimize` failed). Also step 6, which had the scheduler
in root's crontab. After the fixes: the deploy refuses without `.env`, runs clean on an empty server, `golive:start`
makes the owner, 120 of 120 pages pass, gzip and caching headers as in step 5, `backup:db` as www-data writes a `0600`
dump, and nothing in `storage/` is owned by root.
