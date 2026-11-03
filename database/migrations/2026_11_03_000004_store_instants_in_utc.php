<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Instants move from Asia/Jakarta to UTC (user, 2026-11-03: the server stays UTC, each viewer sees their own zone).
 * Every datetime/timestamp value written so far is Jakarta wall-clock time: shift it back 7 hours. Date-only columns
 * (a trip's date, a period's start) are business dates and stay as they are. MySQL only: the sqlite databases (tests,
 * local) are built fresh from the seeders, which already write UTC.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->shift('-');
    }

    public function down(): void
    {
        $this->shift('+');
    }

    private function shift(string $sign): void
    {
        if (DB::getDriverName() !== 'mysql') {
            return;
        }
        $columns = DB::select("SELECT TABLE_NAME t, COLUMN_NAME c FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND DATA_TYPE IN ('datetime', 'timestamp')");
        foreach ($columns as $col) {
            DB::update("UPDATE `{$col->t}` SET `{$col->c}` = `{$col->c}` {$sign} INTERVAL 7 HOUR WHERE `{$col->c}` IS NOT NULL");
        }
    }
};
