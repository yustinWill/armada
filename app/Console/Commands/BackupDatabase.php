<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;

/** The daily copy of the books. Restore steps: docs/BACKUP.md. */
class BackupDatabase extends Command
{
    protected $signature = 'backup:db {--keep=30 : How many dumps to keep}';

    protected $description = 'Dump the database to storage/app/backups, compressed and checked to be complete';

    public function handle(): int
    {
        $db = config('database.connections.'.config('database.default'));
        if ($db['driver'] !== 'mysql') {
            $this->error('backup:db only dumps MySQL.');

            return self::FAILURE;
        }

        $dir = storage_path('app/backups');
        File::ensureDirectoryExists($dir, 0700);
        $file = $dir.'/armada-'.now()->format('Ymd-His').'.sql.gz';
        $tmp = escapeshellarg($file.'.tmp');

        // the password goes in a 0600 file, so it never shows in the process list
        $login = tempnam(sys_get_temp_dir(), 'armada-backup');
        $quote = fn ($v) => '"'.addcslashes((string) $v, '"\\').'"';
        file_put_contents($login, "[client]\nuser={$quote($db['username'])}\npassword={$quote($db['password'])}\n"
            .($db['unix_socket'] ? "socket={$quote($db['unix_socket'])}\n" : "host={$quote($db['host'])}\nport={$db['port']}\n"));

        // a dump cut short still gzips cleanly, so only its last line proves it finished
        $result = Process::timeout(900)->run(['bash', '-c', 'set -euo pipefail; '
            .'mysqldump --defaults-extra-file='.escapeshellarg($login).' --single-transaction --no-tablespaces '.escapeshellarg($db['database'])." | gzip > $tmp; "
            ."gzip -dc $tmp | tail -1 | grep -q 'Dump completed'; chmod 600 $tmp; mv $tmp ".escapeshellarg($file)]);
        unlink($login);

        if ($result->failed()) {
            File::delete($file.'.tmp');
            $this->error('Backup failed: '.$result->errorOutput());

            return self::FAILURE;
        }

        collect(File::glob($dir.'/armada-*.sql.gz'))->sort()->reverse()->slice((int) $this->option('keep'))->each(fn ($old) => File::delete($old));
        $this->info('Backed up to '.$file);

        return self::SUCCESS;
    }
}
