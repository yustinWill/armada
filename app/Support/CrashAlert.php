<?php

namespace App\Support;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

/**
 * A crash (anything Laravel reports, so not a 403/404/validation error) posted to DISCORD_WEBHOOK_URL, the backup
 * alerts' channel. Only the page, the user and the error go out, never the request's fields; a query error sends
 * its SQL with placeholders, not the values. The same error is sent once per 10 minutes. The full trace stays in
 * storage/logs/laravel.log. Never throws: an unset or dead webhook changes nothing.
 */
class CrashAlert
{
    public static function send(Throwable $e): void
    {
        $url = config('services.discord.webhook_url');
        if (! $url) {
            return;
        }
        rescue(function () use ($e, $url) { // inside: the cache may be the database that just failed
            if (! Cache::add('crash-alert:'.md5($e::class.$e->getFile().$e->getLine()), 1, 600)) {
                return;
            }
            $request = request()->route() ? request() : null; // none for a command or the scheduler
            $message = $e instanceof QueryException ? ($e->errorInfo[2] ?? 'query error').' | '.$e->getSql() : $e->getMessage();
            Http::timeout(5)->post($url, ['content' => Str::limit(implode("\n", array_filter([
                '**armada '.config('app.env').'**: error',
                $request ? $request->method().' '.$request->path().' · '.($request->user()?->name ?? 'tamu') : 'perintah / jadwal',
                class_basename($e).': '.Str::limit($message, 900),
                str_replace(base_path().'/', '', $e->getFile()).':'.$e->getLine(),
            ])), 1900)]);
        }, report: false);
    }
}
