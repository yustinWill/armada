<?php

namespace App\Providers;

use App\Models\ChangeLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Model::preventLazyLoading(! app()->isProduction());
        foreach (array_keys(ChangeLog::ACTIONS) as $action) {
            Event::listen("eloquent.{$action}: *", fn (string $event, array $data) => ChangeLog::record($action, $data[0]));
        }
    }
}
