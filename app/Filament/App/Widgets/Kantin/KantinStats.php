<?php

namespace App\Filament\App\Widgets\Kantin;

use App\Filament\App\Pages\Kantin\Kasir;
use App\Filament\App\Pages\Kantin\LabaRugi;
use App\Filament\App\Pages\Kantin\SiapaBerutang;
use App\Services\Kantin\Report;
use Filament\Facades\Filament;
use Filament\Widgets\StatsOverviewWidget;
use Filament\Widgets\StatsOverviewWidget\Stat;
use Illuminate\Support\Carbon;

class KantinStats extends StatsOverviewWidget
{
    use KantinOnly;

    protected static ?int $sort = -10;

    protected function getStats(): array
    {
        $company = Filament::getTenant();
        $rp = fn ($v) => 'Rp '.number_format($v, 0, ',', '.');
        $pct = fn ($t) => $t['amount'] ? ' · margin '.number_format($t['margin'] / $t['amount'] * 100, 1, ',', '.').'%' : '';
        $last = Report::lastDay($company) ?? now()->toDateString();
        $day = Report::total(Report::days($company, $last, $last));
        $period = $company->periodOn($last);
        $sum = $period ? Report::total(Report::days($company, $period->starts_on, $period->ends_on)) : Report::total(collect());
        $owing = SiapaBerutang::owing($company->id)->get();

        return [
            Stat::make('Penjualan '.Carbon::parse($last)->translatedFormat('j M'), $rp($day['amount']))
                ->description("{$day['count']} nota · laba kotor {$rp($day['margin'])}")->url(Kasir::getUrl()),
            Stat::make('Penjualan '.($period?->name ?? 'periode'), $rp($sum['amount']))
                ->description("{$sum['count']} nota · {$sum['days']} hari")->url(LabaRugi::getUrl()),
            Stat::make('Laba kotor periode', $rp($sum['margin']))
                ->description('HPP '.$rp($sum['hpp']).$pct($sum))->color($sum['margin'] < 0 ? 'danger' : 'success')->url(LabaRugi::getUrl()),
            Stat::make('Piutang staf & sopir', $rp($owing->sum('owed')))
                ->description("{$owing->count()} orang · potong {$rp($owing->sum('potong'))}")->url(SiapaBerutang::getUrl()),
        ];
    }
}
