# Database backup

`php artisan backup:db` writes `storage/app/backups/armada-<date>-<time>.sql.gz` and keeps the newest 30. It runs daily at 01:30 WIB. A dump that didn't finish is thrown away and never counts towards the 30.

## Setup on each server

1. Add the scheduler as the web user (`crontab -u www-data -e`). Without this line nothing runs and nothing warns you:
   ```
   * * * * * cd /var/www/<app> && php artisan schedule:run >> /dev/null 2>&1
   ```
2. Set `DISCORD_WEBHOOK_URL` in the server's `.env`, then run `php artisan config:cache`. A failed backup posts there and writes to `storage/logs/backup.log`.
3. Copy the dumps off the server. They sit on the same disk as the database, so a lost server loses both. **Not set up yet: the destination is the user's decision.**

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
