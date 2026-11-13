<?php

namespace App\Support;

use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Kantin\Sale;
use App\Models\Kantin\SaleLine;
use App\Models\User;
use App\Models\Workshop\Receipt;
use App\Models\Workshop\WorkOrder;
use App\Models\Workshop\WorkOrderLine;
use App\Services\Kantin\Report;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

use function Illuminate\Support\defer;

/**
 * The business channels on Discord (user, 2026-11-11), one webhook per channel and server: kantin (a day summary and
 * each cancelled nota), workshop (vehicle in, each finished work order, each payment, a day summary) and hauling (each
 * trip leaving, arriving or cancelled, and fuel claims over tolerance). Crashes and backups stay on DISCORD_WEBHOOK_URL
 * (CrashAlert). A message goes out only once the save has committed, after the page has answered; an unset or dead
 * webhook changes nothing.
 */
final class Feed
{
    public static function post(string $channel, string $text): void
    {
        $url = config("services.discord.{$channel}");
        if (! $url) {
            return;
        }
        $content = Str::limit((app()->isProduction() ? '' : '['.config('app.env').'] ').$text, 1900);
        DB::afterCommit(fn () => defer(fn () => rescue(fn () => Http::timeout(5)->post($url, ['content' => $content]), report: false)));
    }

    private static function rp(float $n): string
    {
        return 'Rp '.number_format($n, 0, ',', '.');
    }

    private static function num(float $n, int $digits = 0): string
    {
        return number_format($n, $digits, ',', '.');
    }

    // ---- kantin

    public static function saleCancelled(Sale $sale, ?User $by): void
    {
        $who = $sale->payment === 'credit' ? ' · kredit '.$sale->contact?->label : ' · tunai';
        self::post('kantin', "🗑️ **Nota dibatalkan** {$sale->number} · ".self::rp($sale->total)."{$who} · {$sale->date->translatedFormat('j M')} · oleh ".($by?->name ?? '-'));
    }

    public static function kantinDay(Company $company, string $day): void
    {
        $sales = Sale::withoutGlobalScopes()->where('company_id', $company->id)->whereNull('source')->where('date', $day);
        $days = Report::days($company, $day, $day);
        $t = Report::total($days);
        $sheet = (float) $days->sum('sheet'); // days typed as one total (DayTotal), not rung on the till
        $cash = (float) $sales->clone()->where('payment', 'cash')->sum('total');
        $credit = (float) $sales->clone()->where('payment', 'credit')->sum('total');
        $lines = SaleLine::whereIn('sale_id', $sales->clone()->select('id'))->with('item')->get()->groupBy('item_id');
        $top = $lines->map(fn ($l) => [$l->first()->item->name, $l->sum('qty')])->sortByDesc(1)->take(5)
            ->map(fn ($x) => "{$x[0]} {$x[1]}")->join(', ');
        $loss = $lines->filter(fn ($l) => $l->sum('hpp') > $l->sum('amount'))->map(fn ($l) => $l->first()->item->name)->join(', ');

        self::post('kantin', implode("\n", array_filter([
            "📊 **{$company->short}, ".BusinessTime::day(Carbon::parse($day)).'**',
            "{$t['count']} nota · ".self::rp($t['amount']).' (tunai '.self::rp($cash).', kredit '.self::rp($credit)
                .($sheet > 0 ? ', lembar harian '.self::rp($sheet) : '').') · laba kotor '.self::rp($t['margin']),
            $top ? "Terlaris: {$top}" : 'Tidak ada penjualan.',
            $loss ? "⚠️ Terjual di bawah harga beli: {$loss}" : null,
        ])));
    }

    // ---- workshop

    public static function workOrderIn(WorkOrder $wo): void
    {
        $wo->loadMissing('vehicle');
        self::post('workshop', "🔧 **Kendaraan masuk** {$wo->number} · {$wo->vehicle->code} · {$wo->bill_to}".($wo->complaint ? ' · '.Str::limit($wo->complaint, 120) : ''));
    }

    public static function workOrderDone(WorkOrder $wo): void
    {
        $wo->loadMissing('vehicle', 'mechanics');
        $pay = strtolower(WorkOrder::PAYMENTS[$wo->payment]).($wo->due_on ? ', jatuh tempo '.$wo->due_on->translatedFormat('j M') : '');
        $mech = $wo->mechanics->pluck('name')->join(', ');
        self::post('workshop', "✅ **Selesai** {$wo->number} · {$wo->vehicle->code} · {$wo->bill_to} · ".self::rp($wo->total)." ({$pay})".($mech ? " · mekanik {$mech}" : ''));
    }

    public static function receipt(WorkOrder $wo, Receipt $receipt, ?User $by): void
    {
        $left = $wo->total - $wo->receipts()->sum('amount');
        self::post('workshop', "💰 **Pembayaran** {$wo->number} · {$wo->bill_to} · ".self::rp($receipt->amount).' · '.($left > 0 ? 'sisa '.self::rp($left) : 'lunas').' · dicatat '.($by?->name ?? '-'));
    }

    public static function receiptRemoved(WorkOrder $wo, Receipt $receipt, ?User $by): void
    {
        self::post('workshop', "↩️ **Pembayaran dihapus** {$wo->number} · {$wo->bill_to} · ".self::rp($receipt->amount).' tanggal '.$receipt->date->translatedFormat('j M Y').' · sisa '.self::rp($wo->total - $wo->receipts()->sum('amount')).' · oleh '.($by?->name ?? '-'));
    }

    public static function workshopDay(Company $company, string $day): void
    {
        [$from, $to] = [BusinessTime::at("{$day} 00:00"), BusinessTime::at("{$day} 00:00")->addDay()];
        $done = WorkOrder::withoutGlobalScopes()->where('company_id', $company->id)->whereNull('source')->where('date', $day)->get();
        $in = WorkOrder::withoutGlobalScopes()->where('company_id', $company->id)->whereNull('source')->where('in_at', '>=', $from)->where('in_at', '<', $to)->count();
        $paid = (float) Receipt::whereHas('workOrder', fn ($q) => $q->withoutGlobalScopes()->where('company_id', $company->id))->where('date', $day)->sum('amount');
        $open = WorkOrder::withoutGlobalScopes()->where('company_id', $company->id)->unpaid()->get()->sum(fn ($wo) => $wo->total - $wo->paid);
        // parts out at HPP Rp 0 (no buy price yet) count as pure margin: the same check as the owner pages (Owner\Figures)
        $zero = WorkOrderLine::whereIn('work_order_id', $done->pluck('id'))->whereNotNull('unit_cost')->where('unit_cost', '<=', 0)
            ->with('item')->get()->pluck('item.name')->unique()->values();

        self::post('workshop', implode("\n", array_filter([
            "📊 **{$company->short}, ".BusinessTime::day(Carbon::parse($day)).'**',
            "{$in} masuk · {$done->count()} selesai · penjualan ".self::rp($done->sum('total')).' · laba kotor '.self::rp($done->sum('total') - $done->sum('cost')),
            'Pembayaran diterima '.self::rp($paid).' · piutang terbuka '.self::rp($open),
            $zero->isEmpty() ? null : '⚠️ Keluar dengan HPP Rp 0, laba kotor terlalu tinggi: '.$zero->take(10)->join(', ')
                .($zero->count() > 10 ? ' +'.($zero->count() - 10).' lagi' : '').'. Isi harga beli di Barang & Stok.',
        ])));
    }

    // ---- hauling

    private static function tripHead(Trip $trip): string
    {
        $trip->loadMissing('truck', 'driver', 'route.origin', 'route.destination');

        return "{$trip->number} · {$trip->truck->code} · {$trip->driver->name} · {$trip->route->origin->name} → {$trip->route->destination->name}";
    }

    public static function tripIssued(Trip $trip): void
    {
        self::post('hauling', '🚚 **Berangkat** '.self::tripHead($trip).' · uang jalan '.self::rp($trip->advance));
    }

    public static function tripArrived(Trip $trip, bool $correction = false): void
    {
        $shrink = $trip->shrinkPct();
        $over = $trip->isShrinkOver() ? ' ⚠️ susut di atas toleransi '.self::num($trip->shrink_tolerance_pct * 100, 1).'%' : '';
        self::post('hauling', ($correction ? '✏️ **Tiba dikoreksi** ' : '🏁 **Tiba** ').self::tripHead($trip).' · netto '.self::num($trip->destination_kg).' kg'
            .($shrink !== null ? ' · susut '.self::num($shrink * 100, 2).'%' : '').' · pendapatan '.self::rp($trip->income).$over);
    }

    public static function tripCancelled(Trip $trip, ?User $by): void
    {
        self::post('hauling', '❌ **Batal** '.self::tripHead($trip).' · uang jalan '.self::rp($trip->advance).' harus dikembalikan · oleh '.($by?->name ?? '-'));
    }

    public static function claimOver(FuelClaim $claim, Setting $s): void
    {
        if (! $claim->isOver($s)) {
            return;
        }
        $claim->loadMissing('truck', 'driver');
        self::post('hauling', "⚠️ **Solar di atas toleransi** {$claim->number} · {$claim->truck->code} · {$claim->driver->name} · "
            .self::num($claim->liters()).' L vs standar '.self::num($claim->standard_liters).' L ('.sprintf('%+.0f%%', $claim->variance() * 100).') · kelebihan '.self::rp($claim->excessAmount($s)));
    }
}
