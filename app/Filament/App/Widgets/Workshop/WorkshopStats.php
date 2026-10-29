<?php

namespace App\Filament\App\Widgets\Workshop;

use App\Filament\App\Pages\Workshop\Receivables;
use App\Models\Company;
use App\Models\Deduction;
use App\Models\Item;
use App\Models\Workshop\WorkOrder;
use App\Models\Workshop\WorkOrderLine;
use App\Services\Workshop\Commissions;
use Filament\Facades\Filament;
use Filament\Widgets\StatsOverviewWidget;
use Filament\Widgets\StatsOverviewWidget\Stat;

class WorkshopStats extends StatsOverviewWidget
{
    protected static ?int $sort = 1;

    public static function canView(): bool
    {
        return Filament::getTenant()?->code === Company::WORKSHOP;
    }

    protected function getColumns(): int
    {
        return 3;
    }

    protected function getStats(): array
    {
        $company = Filament::getTenant()->id;
        $rp = fn ($v) => 'Rp '.number_format($v, 0, ',', '.');
        $open = WorkOrder::where('company_id', $company)->open()->withCount('mechanics')->get();
        $period = Commissions::defaultPeriod($company);
        $done = WorkOrder::where('company_id', $company)->done()
            ->when($period, fn ($q) => $q->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()]));
        $parts = WorkOrderLine::whereIn('work_order_id', (clone $done)->select('id'))->whereNotNull('unit_cost')->get(['qty', 'amount', 'unit_cost']);
        $known = $parts->where('unit_cost', '>', 0);
        $knownSales = $known->sum('amount');
        $unpaid = Receivables::unpaid($company)->get()->sum(fn ($wo) => $wo->total - $wo->paid);
        $potong = Deduction::withoutGlobalScopes()->open()->where('company_id', $company)->sum('amount');
        $low = Item::where('company_id', $company)->where('kind', '!=', 'service')
            ->whereRaw('COALESCE((SELECT SUM(qty) FROM stock_movements m WHERE m.item_id = items.id), 0) <= items.min_stock')->count();

        return [
            Stat::make('Di bengkel sekarang', $open->count())
                ->description($open->where('mechanics_count', '>', 0)->count().' dikerjakan · '.$open->where('mechanics_count', 0)->count().' menunggu'),
            Stat::make('Penjualan '.($period?->name ?? ''), $rp((clone $done)->sum('total')))
                ->description((clone $done)->count().' WO · jasa '.$rp((clone $done)->sum('service_total'))),
            Stat::make('Margin barang', $knownSales ? number_format(($knownSales - $known->sum(fn ($l) => $l->qty * $l->unit_cost)) / $knownSales * 100, 1, ',', '.').'%' : '–')
                ->description('dari '.$rp($knownSales).' penjualan barang yang HPP-nya ada'),
            Stat::make('Piutang belum lunas', $rp($unpaid + $potong))->description('kredit '.$rp($unpaid).' · potong '.$rp($potong)),
            Stat::make('Stok di bawah minimum', $low)->description('suku cadang, termasuk yang habis / minus')->color($low ? 'danger' : null),
            Stat::make('Barang terjual dengan HPP Rp 0', $parts->where('unit_cost', '<=', 0)->count().' baris')
                ->description($rp($parts->where('unit_cost', '<=', 0)->sum('amount')).' penjualan tanpa harga beli')->color('warning'),
        ];
    }
}
