<?php

namespace App\Http\Controllers\Kantin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Item;
use App\Services\Kantin\Report;
use Illuminate\Support\Carbon;
use Inertia\Inertia;

/** The kantin Dasbor (called by the base DashboardController for KT): the last day, the period, who owes, what ran out. */
class DashboardController extends Controller
{
    public function __invoke(Company $company)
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
        ]);
    }
}
