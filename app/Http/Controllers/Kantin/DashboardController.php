<?php

namespace App\Http\Controllers\Kantin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Item;
use App\Models\Kantin\Sale;
use App\Services\Kantin\Report;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;

/**
 * The kantin Dasbor (called by the base DashboardController for KT): the last day, the period, who owes, what ran out,
 * and the notes rung on a chosen day between two clock times (a shift), with their totals per payment.
 */
class DashboardController extends Controller
{
    public function __invoke(Request $request, Company $company)
    {
        $last = Report::lastDay($company) ?? now()->toDateString();
        $day = Report::total(Report::days($company, $last, $last));
        $period = $company->periodOn($last);
        $days = $period ? Report::days($company, $period->starts_on, $period->ends_on) : collect();
        $owing = Report::owing($company->id)->orderByDesc('owed')->get();

        return Inertia::render('kantin/dashboard', [
            'lastDay' => Carbon::parse($last)->translatedFormat('j M'),
            'period' => $period ? "{$period->name} · {$period->starts_on->translatedFormat('j M')}–{$period->ends_on->translatedFormat('j M Y')}" : null,
            'day' => $day,
            'sum' => Report::total($days),
            'daily' => $days->values()->map(fn ($d) => ['day' => Carbon::parse($d['date'])->format('j/n'), 'amount' => round($d['amount']), 'margin' => round($d['margin'])]),
            'owing' => [
                'people' => $owing->count(), 'owed' => (float) $owing->sum('owed'), 'potong' => (float) $owing->sum('potong'),
                'top' => $owing->take(5)->map(fn ($c) => ['id' => $c->id, 'label' => $c->label, 'credit' => (float) $c->credit, 'potong' => (float) $c->potong])->values(),
            ],
            // the sheet's minimum is 0, so this is "habis" and "minus" until admins set one
            'lowStock' => Item::where('kind', '!=', 'service')->withSum('movements as on_hand', 'qty')
                ->whereRaw('COALESCE((SELECT SUM(qty) FROM stock_movements m WHERE m.item_id = items.id), 0) <= items.min_stock')
                ->orderBy('on_hand')->limit(8)->get()->map(fn (Item $i) => ['id' => $i->id, 'label' => $i->label, 'onHand' => (float) $i->on_hand]),
            'overpriced' => ProfitController::overpriced($company),
            'shift' => $this->shift($request, $last),
        ]);
    }

    /** The notes of ?tanggal= (default the last day with sales) rung between ?dari= and ?sampai= (HH:MM, default the whole day). */
    private function shift(Request $request, string $last): array
    {
        $time = fn (string $key, string $default) => preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', (string) $request->query($key)) ? $request->query($key) : $default;
        $date = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $request->query('tanggal')) ? $request->query('tanggal') : $last;
        [$from, $to] = [$time('dari', '00:00'), $time('sampai', '23:59')];
        $sales = Sale::with('contact', 'lines.item', 'deduction')->where('date', $date)
            ->whereTime('created_at', '>=', "{$from}:00")->whereTime('created_at', '<=', "{$to}:59")
            ->orderBy('created_at')->orderBy('number')->get();

        return [
            'date' => $date, 'from' => $from, 'to' => $to,
            'rows' => $sales->map(fn (Sale $s) => SaleController::row($s) + ['time' => $s->created_at->format('H:i')]),
            'byPayment' => collect(Sale::PAYMENTS)->map(fn ($label, $key) => ['label' => $label, 'count' => $sales->where('payment', $key)->count(), 'amount' => (float) $sales->where('payment', $key)->sum('total')]),
        ];
    }
}
