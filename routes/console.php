<?php

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schedule;

// needs the server's cron line: docs/BACKUP.md
Schedule::command('backup:db')->dailyAt('01:30')->timezone('Asia/Jakarta')
    ->appendOutputTo(storage_path('logs/backup.log'))
    ->onFailure(fn () => config('services.discord.webhook_url') && rescue(fn () => Http::timeout(5)->post(config('services.discord.webhook_url'), [
        'content' => 'armada: cadangan database gagal. Lihat storage/logs/backup.log di server.',
    ])));
