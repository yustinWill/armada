# Database backup

`php artisan backup:db` writes `storage/app/backups/armada-<date>-<time>.sql.gz` and keeps the newest 30. It runs daily at 01:30 WIB. A dump that didn't finish is thrown away and never counts towards the 30.

## Setup on each server

1. Add the scheduler as the web user (`crontab -u www-data -e`). Without this line nothing runs and nothing warns you:
   ```
   * * * * * cd /var/www/<app> && php artisan schedule:run >> /dev/null 2>&1
   ```
2. Set `DISCORD_WEBHOOK_URL` in the server's `.env`, then run `php artisan config:cache`. A failed backup posts there and writes to `storage/logs/backup.log`.
3. Copy the dumps off the server. They sit on the same disk as the database, so a lost server loses both. **Production's go to the staging server (user, 2026-11-08):** staging pulls them each night over SSH, with a key that can only read the backups folder.
   - On staging, as root: `ssh-keygen -t ed25519 -N '' -f /root/.ssh/armada_prod_pull` and `mkdir -m 700 /root/armada-prod-backups`.
   - On production, add that public key to root's `~/.ssh/authorized_keys`, locked to reading the backups folder:
     ```
     command="/usr/bin/rrsync -ro /var/www/armada/storage/app/backups",restrict ssh-ed25519 AAAA… armada-prod-pull
     ```
   - On staging, `crontab -e` for root. The line pulls at 02:00 WIB (production dumps at 01:30) and keeps 90 days:
     ```
     0 19 * * * rsync -a -e "ssh -i /root/.ssh/armada_prod_pull" root@<prod>: /root/armada-prod-backups/ && find /root/armada-prod-backups -name '*.sql.gz' -mtime +90 -delete
     ```
   - Check it the next morning: `ls -la /root/armada-prod-backups` on staging shows the night's dump. Then restore one there once, as in Restore below.
   - A failed pull sends no alert. Look at that folder now and then; add an alert if it is ever found stale.
   - Both servers sit in one DigitalOcean account, so losing the account loses both. Accepted for now.

The dumps hold staff pay and password hashes: they stay `0600`, in a `0700` folder that the web server doesn't serve.

## Restore

Restore into a new database, never over the live one, so a bad dump costs nothing.

1. Create the database, and give the app's user rights on it.
2. Load the dump:
   ```bash
   gzip -dc storage/app/backups/armada-<date>-<time>.sql.gz | mysql -u <app user> -p <new database>
   ```
3. Point `DB_DATABASE` in `.env` at it, run `php artisan config:cache`, and check the owner pages.
4. Entries made after that dump are gone. Tell the admins which day to re-enter from.

## Drill (2026-11-05)

Run on a scratch MySQL 8.0.46 holding the full Lark load, as a user with rights on its own databases only, like the server's.

| Check | Result |
|---|---|
| Restored against the original | 51 tables, 4.604 rows, `CHECKSUM TABLE` equal on every one |
| Time | Under 1 s to dump, under 1 s to restore, 90 KB |
| Pages on the restored database | 58 of 58 |
| Wrong password, or a dump cut short | Command fails, leaves no file, keeps the older dumps |
| Failure alert | Reached the webhook, through the scheduler |

Repeat the restore after go-live once real data has grown, and on every new server.
