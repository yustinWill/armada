<?php

namespace App\Filament\App\Widgets\Hauling;

use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\Trip;
use App\Services\Hauling\Periods;
use App\Services\Hauling\TruckProfit;
use Filament\Facades\Filament;
use Filament\Widgets\StatsOverviewWidget;
use Filament\Widgets\StatsOverviewWidget\Stat;

/** The current period at a glance, with what needs the admin today. */
class HaulingStats extends StatsOverviewWidget
{
    protected static ?int $sort = 1;

    public static function canView(): bool
    {
        return Filament::getTenant()?->code === Company::HAULING;
    }

    protected function getHeading(): ?string
    {
        return 'Periode berjalan: '.(Periods::current()?->name ?? '–');
    }

    protected function getStats(): array
    {
        $period = Periods::current();
        if (! $period) {
            return [];
        }
        $rows = TruckProfit::forPeriod($period);
        $rp = fn ($v) => 'Rp '.number_format($v / 1e6, 1, ',', '.').' jt';
        $liters = $rows->sum('fuel_liters');
        $standard = $rows->sum('standard_liters');
        $open = Trip::where('status', 'open')->count();
        $pending = FuelClaim::where('status', 'pending')->count();
        $receivable = Invoice::withSum('payments', 'amount')->get()->sum(fn (Invoice $i) => max(0, $i->amount - $i->payments_sum_amount));

        return [
            Stat::make('Ritase', number_format($rows->sum('trips'), 0, ',', '.'))
                ->description(number_format($rows->sum('tonnes'), 0, ',', '.').' ton · '.$rows->count().' truk'),
            Stat::make('Pendapatan', $rp($rows->sum('income'))),
            Stat::make('Laba truk', $rp($rows->sum('profit')))->color($rows->sum('profit') < 0 ? 'danger' : 'success')
                ->description($rows->where('profit', '<', 0)->count().' truk rugi'),
            Stat::make('Solar vs standar', $standard ? sprintf('%+.0f%%', ($liters - $standard) / $standard * 100) : '–')
                ->color($standard && $liters > $standard * 1.1 ? 'danger' : 'success')->description(number_format($liters, 0, ',', '.').' L diklaim'),
            Stat::make('Surat tugas berjalan', (string) $open)->description('belum isi timbangan')->color($open ? 'warning' : null),
            Stat::make('Klaim solar menunggu', (string) $pending)->color($pending ? 'warning' : null),
            Stat::make('Piutang pelanggan', $rp($receivable)),
        ];
    }
}
