<?php

namespace App\Console\Commands;

use App\Models\Company;
use App\Support\BusinessTime;
use App\Support\Feed;
use Illuminate\Console\Command;

/** The day summaries on the Kantin and Bengkel Discord channels (App\Support\Feed), run at 00:05 WITA for the day before. */
class FeedDay extends Command
{
    protected $signature = 'feed:day {--date= : the business day (YYYY-MM-DD); yesterday in WITA by default}';

    protected $description = 'Post the Kantin and Bengkel day summaries to their Discord channels';

    public function handle(): int
    {
        $day = $this->option('date') ?: BusinessTime::today()->subDay()->toDateString();
        foreach (Company::whereIn('code', [Company::KANTIN, Company::WORKSHOP])->get() as $company) {
            $company->code === Company::KANTIN ? Feed::kantinDay($company, $day) : Feed::workshopDay($company, $day);
        }
        $this->info("Ringkasan {$day} dikirim (saluran yang webhook-nya diisi).");

        return self::SUCCESS;
    }
}
