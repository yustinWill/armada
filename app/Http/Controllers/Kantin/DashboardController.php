<?php

namespace App\Http\Controllers\Kantin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Item;
use App\Models\Kantin\DayTotal;
use App\Models\Kantin\Sale;
use App\Models\Shared\OperatingCost;
use App\Services\Owner\Figures;
use App\Services\Kantin\Report;
use App\Support\Access;
use App\Support\BusinessTime;
use App\Support\Scope;
use Carbon\CarbonPeriod;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

/**
 * The kantin Dasbor (called by the base DashboardController for KT): the period (sales, laba kotor, laba bersih, what sells, how it was paid), who owes, what ran out,
 * and the notes rung on a chosen day between two clock times (a shift), with their totals per payment.
 */
class DashboardController extends Controller
{
    public function __invoke(Request $request, Company $company)
    {
        $last = Report::lastDay($company) ?? BusinessTime::today()->toDateString();
        // the Periode section follows the picker; with nothing picked, the month of the last sale
        [$view, $period, $from, $to] = $request->hasAny(['view', 'period'])
            ? Scope::read($request, 'month', first: fn () => collect([Sale::whereNull('source')->min('date'), DayTotal::min('date')])->filter()->min())
            : Scope::monthOf(Carbon::parse($last));
        $days = $from ? Report::days($company, $from, $to) : collect();
        $owing = Report::owing($company->id)->orderByDesc('credit')->get();

        return Inertia::render('kantin/dashboard', [
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            'sum' => Report::total($days),
            ...$this->itemsAndPay($company, $from, $to),
            'costs' => $this->costs($request, $company, $period, $from, $to, Report::total($days)),
            'daily' => $this->daily($days, $from, $to),
            'compare' => $from && $view !== 'all' ? $this->compare($company, $from, $to) : null,
            'owing' => [
                'people' => $owing->count(), 'credit' => (float) $owing->sum('credit'),
                'top' => $owing->take(5)->map(fn ($c) => ['id' => $c->id, 'label' => $c->label, 'credit' => (float) $c->credit])->values(),
            ],
            // the sheet's minimum is 0, so this is "habis" and "minus" until admins set one
            'lowStock' => Item::where('kind', '!=', 'service')->withSum('movements as on_hand', 'qty')
                ->whereRaw('COALESCE((SELECT SUM(qty) FROM stock_movements m WHERE m.item_id = items.id), 0) <= items.min_stock')
                ->orderBy('on_hand')->limit(8)->get()->map(fn (Item $i) => ['id' => $i->id, 'label' => $i->label, 'onHand' => (float) $i->on_hand]),
            'overpriced' => ProfitController::overpriced($company),
            'shift' => $this->shift($request, $last),
        ]);
    }

    /** Every day of the span that is over, a day without sales as zero (today is not over: its sales are not all in). */
    private function daily($days, ?string $from, ?string $to): array
    {
        if (! $from) {
            return [];
        }
        $by = $days->keyBy('date');
        $last = min($to, BusinessTime::today()->subDay()->toDateString());

        return $from > $last ? [] : collect(CarbonPeriod::create($from, $last))->map(function ($d) use ($by) {
            $r = $by[$d->toDateString()] ?? null;

            return ['date' => $d->toDateString(), 'day' => $d->format('j/n'), 'amount' => round($r['amount'] ?? 0), 'margin' => round($r['margin'] ?? 0)];
        })->values()->all();
    }

    /** The same totals for an equally long range just before the span (the rule of the Hauling Dasbor), for the ▲/▼ on the tiles. */
    private function compare(Company $company, string $from, string $to): array
    {
        $length = Carbon::parse($from)->diffInDays(Carbon::parse($to));
        $end = Carbon::parse($from)->subDay();
        $start = $end->copy()->subDays($length);
        $t = Report::total(Report::days($company, $start->toDateString(), $end->toDateString()));

        return ['label' => Scope::span($start, $end), 'amount' => round($t['amount']), 'margin' => round($t['margin']), 'count' => $t['count']];
    }

    /**
     * What sold most and how the notes were paid, in the span. Only the cashier's notes carry items and a payment: the sheet's
     * day totals do not, so `covered` says how much of the span's sales these notes are.
     */
    private function itemsAndPay(Company $company, ?string $from, ?string $to): array
    {
        if (! $from) {
            return ['top' => [], 'pay' => [], 'noted' => 0.0];
        }
        $notes = fn () => Sale::withoutGlobalScopes()->where('company_id', $company->id)->whereNull('source')->whereBetween('date', [$from, $to]);
        $items = Item::withoutGlobalScopes()->where('company_id', $company->id)->get()->keyBy('id');
        $top = DB::table('kantin_sale_lines')->join('kantin_sales', 'kantin_sales.id', '=', 'kantin_sale_lines.sale_id')
            ->where('kantin_sales.company_id', $company->id)->whereNull('kantin_sales.source')->whereBetween('kantin_sales.date', [$from, $to])
            ->groupBy('kantin_sale_lines.item_id')->selectRaw('kantin_sale_lines.item_id, SUM(kantin_sale_lines.qty) qty, SUM(kantin_sale_lines.amount) amount')
            ->orderByDesc('amount')->limit(5)->get();
        $pay = $notes()->groupBy('payment')->selectRaw('payment, COUNT(*) n, SUM(total) amount')->toBase()->get()->keyBy('payment');

        return [
            'top' => $top->map(fn ($r) => ['id' => $r->item_id, 'label' => $items[$r->item_id]->label, 'qty' => (float) $r->qty, 'amount' => (float) $r->amount])->values(),
            'pay' => collect(Sale::PAYMENTS)->map(fn ($label, $key) => ['key' => $key, 'label' => $label, 'count' => (int) ($pay[$key]->n ?? 0), 'amount' => (float) ($pay[$key]->amount ?? 0)])->values(),
            'noted' => (float) $notes()->sum('total'),
        ];
    }

    /**
     * Biaya Operasional in the span and, for a period or a whole calendar month (which Laba Rugi can work out), laba bersih after
     * them and the salaries. Laba bersih comes only with the reports ability, as salaries do; null when the span is neither.
     */
    private function costs(Request $request, Company $company, $period, ?string $from, ?string $to, array $total): array
    {
        $spent = $from ? (float) OperatingCost::withoutGlobalScopes()->where('company_id', $company->id)->whereBetween('date', [$from, $to])->sum('amount') : 0.0;
        $code = Scope::figuresCode($period, $from, $to);
        $pnl = $code && Access::allows($request->user(), $company, 'reports') ? app(Figures::class)->pnl(Company::KANTIN, $code) : null;
        $net = $pnl ? collect($pnl['pendapatan'])->sum(1) - collect($pnl['hpp'])->sum(1) - collect($pnl['beban'])->sum(1) : null;

        return ['operating' => $spent, 'net' => $net !== null ? round($net) : null];
    }

    /** The notes of ?tanggal= (default the last day with sales) rung between ?dari= and ?sampai= (HH:MM, default the whole day). */
    private function shift(Request $request, string $last): array
    {
        $time = fn (string $key, string $default) => preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', (string) $request->query($key)) ? $request->query($key) : $default;
        $date = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $request->query('tanggal')) ? $request->query('tanggal') : $last;
        [$from, $to] = [$time('dari', '00:00'), $time('sampai', '23:59')];
        // the notes of that sales date rung between the hours, read on the viewer's wall clock (instants are UTC)
        $zone = BusinessTime::clientZone();
        $sales = Sale::with('contact', 'lines.item', 'deduction')->where('date', $date)->orderBy('created_at')->orderBy('number')->get()
            ->filter(fn (Sale $s) => ($t = $s->created_at->copy()->setTimezone($zone)->format('H:i')) >= $from && $t <= $to)->values();

        return [
            'date' => $date, 'from' => $from, 'to' => $to,
            'rows' => $sales->map(fn (Sale $s) => SaleController::row($s) + ['at' => BusinessTime::iso($s->created_at)]),
            'byPayment' => collect(Sale::PAYMENTS)->map(fn ($label, $key) => ['label' => $label, 'count' => $sales->where('payment', $key)->count(), 'amount' => (float) $sales->where('payment', $key)->sum('total')]),
        ];
    }
}
