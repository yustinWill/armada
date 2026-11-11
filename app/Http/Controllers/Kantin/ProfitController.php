<?php

namespace App\Http\Controllers\Kantin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Period;
use App\Models\Shared\OperatingCost;
use App\Services\Kantin\Report;
use App\Services\Payroll;
use App\Support\Scope;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** Laba Rugi kantin: laba kotor (sales − moving-average HPP) per day of a period, and per period with staff salaries and laba bersih. */
class ProfitController extends Controller
{
    public function index(Request $request, Company $company)
    {
        $periods = Period::orderBy('starts_on')->get();
        // default: the period of the last sale, so the Sep 2026 sample opens on its data
        $current = $periods->firstWhere('id', (int) $request->query('period'))
            ?? $company->periodOn(Report::lastDay($company)) ?? $company->periodOn() ?? $periods->last();
        $days = $current ? Report::days($company, $current->starts_on, $current->ends_on) : collect();
        $label = fn (Period $p) => "{$p->name} · {$p->starts_on->translatedFormat('j M')}–{$p->ends_on->translatedFormat('j M Y')}";

        return Inertia::render('kantin/profit', [
            'period' => $current?->id,
            ...Scope::forPeriod($current),
            'days' => $days->values()->map(fn ($d) => $d + ['label' => now()->parse($d['date'])->translatedFormat('D, j M Y')]),
            'total' => $current ? self::withPay(Report::total($days), $current) : Report::total($days),
            'byPeriod' => $periods->map(fn (Period $p) => ['id' => $p->id, 'name' => $p->name, 'range' => str($label($p))->after(' · ')->toString()]
                + self::withPay(Report::total(Report::days($company, $p->starts_on, $p->ends_on)), $p)),
            'overpriced' => self::overpriced($company),
        ]);
    }

    /** Report::total plus the period's staff salaries (Payroll::cost: posted, or base pay as an estimate), Biaya Operasional and laba bersih. */
    private static function withPay(array $total, Period $period): array
    {
        $pay = Payroll::cost($period);
        $costs = collect(OperatingCost::forPeriod($period))->sum(1);

        return $total + ['salaries' => $pay['total'], 'estimate' => $pay['estimate'], 'costs' => $costs, 'net' => $total['margin'] - $pay['total'] - $costs];
    }

    /** Goods bought above their sell price (pack price vs piece price), shown as a warning on Laba Rugi and the Dasbor. */
    public static function overpriced(Company $company): array
    {
        return Report::overpriced($company)->map(fn ($i) => ['id' => $i->id, 'code' => $i->code, 'label' => $i->label, 'buy' => $i->buy_price, 'sell' => $i->sell_price])->all();
    }
}
