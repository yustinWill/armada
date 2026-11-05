<?php

namespace Tests\Feature;

use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Tests\TestCase;

class BackupDatabaseTest extends TestCase
{
    private string $dir;

    protected function setUp(): void
    {
        parent::setUp();
        $root = sys_get_temp_dir().'/armada-backup-test-'.uniqid();
        $this->app->useStoragePath($root);
        $this->dir = $root.'/app/backups';
        File::ensureDirectoryExists($this->dir);
        foreach (['20260101-013000', '20260102-013000', '20260103-013000'] as $day) {
            touch("$this->dir/armada-$day.sql.gz");
        }
        config(['database.default' => 'mysql', 'database.connections.mysql.password' => 'rahasia']);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory(dirname($this->dir, 2));
        parent::tearDown();
    }

    public function test_a_good_dump_prunes_to_the_newest_and_keeps_the_password_off_the_command_line(): void
    {
        Process::fake();

        $this->artisan('backup:db', ['--keep' => 2])->assertSuccessful();

        Process::assertRan(fn (PendingProcess $p) => str_contains($p->command[2], '--single-transaction') && ! str_contains($p->command[2], 'rahasia'));
        $this->assertSame(['armada-20260102-013000.sql.gz', 'armada-20260103-013000.sql.gz'], array_map('basename', File::glob($this->dir.'/*.gz')));
    }

    public function test_a_failed_dump_deletes_nothing_and_fails_so_the_alert_fires(): void
    {
        Process::fake(fn () => Process::result(errorOutput: 'Access denied', exitCode: 2));

        $this->artisan('backup:db', ['--keep' => 1])->assertFailed();

        $this->assertCount(3, File::glob($this->dir.'/*.gz'));
    }

    public function test_only_mysql_is_dumped(): void
    {
        config(['database.default' => 'sqlite']);

        $this->artisan('backup:db')->assertFailed();
    }
}
