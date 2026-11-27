<?php

namespace App\Http\Controllers\Workshop;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Deduction;
use App\Models\Hauling\Expense;
use App\Models\Item;
use App\Models\Workshop\WorkOrder;
use App\Models\Workshop\WorkOrderLine;
use App\Services\Owner\Figures;
use App\Services\Workshop\Commissions;
use App\Services\Workshop\MechanicStatus;
use App\Support\Access;
use App\Support\BusinessTime;
use App\Support\Scope;
use Carbon\CarbonPeriod;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

/**
 * Bengkel WSTA's Dasbor: what is in the workshop now, each mechanic's status, receivables and stock to reorder; and for the scope picked its
 * sales (per day, to Hauling or outside), what sold most, part margin with how much of it is known, commission and laba bersih.
 */
class DashboardController extends Controller
{
    public function __invoke(Request $request, Company $company)
    {
        $open = WorkOrder::open()->with('vehicle', 'mechanics')->orderBy('in_at')->get();
        // the Periode section follows the picker; with nothing picked, the month of the period commissions are being worked out for
        $default = Commissions::defaultPeriod($company->id);
        [$view, $period, $from, $to] = $request->hasAny(['view', 'period'])
            ? Scope::read($request, 'month', first: fn () => WorkOrder::done()->whereNull('source')->min('date'))
            : Scope::monthOf($default?->starts_on ?? BusinessTime::today());
        $done = WorkOrder::done()->whereNull('source')->when($from, fn ($q) => $q->whereBetween('date', [$from, $to]));
        $parts = WorkOrderLine::whereIn('work_order_id', (clone $done)->select('id'))->whereNotNull('unit_cost')->get(['qty', 'amount', 'unit_cost']);
        $known = $parts->where('unit_cost', '>', 0);
        $zero = $parts->where('unit_cost', '<=', 0);
        $unpaid = WorkOrder::unpaid()->with('vehicle')->get();
        $credit = $unpaid->sum(fn ($wo) => $wo->total - $wo->paid);
        $onHand = 'COALESCE((SELECT SUM(qty) FROM stock_movements m WHERE m.item_id = items.id), 0)';

        return Inertia::render('workshop/dashboard', [
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            'kpis' => [
                'open' => $open->count(), 'working' => $open->filter(fn ($wo) => $wo->mechanics->isNotEmpty())->count(),
                'sales' => (float) (clone $done)->sum('total'), 'orders' => (clone $done)->count(), 'services' => (float) (clone $done)->sum('service_total'),
                'partSales' => $known->sum('amount'), 'partMargin' => $known->sum('amount') ? ($known->sum('amount') - $known->sum(fn ($l) => $l->qty * $l->unit_cost)) / $known->sum('amount') : null,
                'credit' => $credit, 'creditHauling' => $unpaid->filter(fn ($wo) => $wo->vehicle->type === 'internal')->sum(fn ($wo) => $wo->total - $wo->paid),
                'potong' => (float) Deduction::open()->sum('amount'),
                'lowStock' => Item::where('kind', '!=', 'service')->whereRaw("{$onHand} <= items.min_stock")->count(),
                'zeroLines' => $zero->count(), 'zeroSales' => $zero->sum('amount'), 'partCover' => $parts->sum('amount') ? $known->sum('amount') / $parts->sum('amount') : null,
                ...$this->bottomLine($request, $company, $period, $from, $to),
                // work billed to Hauling in the scope: Bengkel's revenue and Hauling's cost, eliminated in the combined Laba Rugi
                'toHauling' => $from ? (float) Expense::withoutGlobalScopes()->whereIn('company_id', Company::where('code', Company::HAULING)->select('id'))->whereNotNull('work_order_id')->whereBetween('date', [$from, $to])->sum('amount') : 0.0,
            ],
            'inWorkshop' => $open->map(fn (WorkOrder $wo) => [
                'id' => $wo->id, 'vehicle' => $wo->vehicle->code, 'complaint' => $wo->complaint, 'inAt' => BusinessTime::iso($wo->in_at),
                'mechanics' => $wo->mechanics->pluck('name'),
            ]),
            ...$this->sales($done, $from, $to),
            'compare' => $from && $view !== 'all' ? $this->compare($from, $to) : null,
            'mechanics' => MechanicStatus::all($company->id),
        ]);
    }

    /** Penjualan and work orders of an equally long range just before the span (the rule of the other Dasbor), for the ▲/▼ on the tile. */
    private function compare(string $from, string $to): array
    {
        $length = Carbon::parse($from)->diffInDays(Carbon::parse($to));
        $end = Carbon::parse($from)->subDay();
        $start = $end->copy()->subDays($length);
        $before = WorkOrder::done()->whereNull('source')->whereBetween('date', [$start->toDateString(), $end->toDateString()]);

        return ['label' => Scope::span($start, $end), 'sales' => (float) (clone $before)->sum('total'), 'orders' => (clone $before)->count()];
    }

    /** Penjualan per day split into work billed to Hauling (its own trucks) and outside customers, and the five lines that sold most. */
    private function sales($done, ?string $from, ?string $to): array
    {
        if (! $from) {
            return ['daily' => [], 'top' => []];
        }
        $by = (clone $done)->with('vehicle')->get(['id', 'date', 'total', 'vehicle_id'])->groupBy(fn ($wo) => $wo->date->toDateString());
        $daily = collect(CarbonPeriod::create($from, min($to, BusinessTime::today()->toDateString())))->map(function ($d) use ($by) {
            $day = $by[$d->toDateString()] ?? collect();
            $hauling = $day->filter(fn ($wo) => $wo->vehicle->type === 'internal')->sum('total');

            return ['day' => $d->format('j/n'), 'hauling' => round($hauling), 'outside' => round($day->sum('total') - $hauling)];
        })->values();
        $top = DB::table('workshop_work_order_lines as l')->join('items', 'items.id', '=', 'l.item_id')
            ->whereIn('l.work_order_id', (clone $done)->select('id'))->groupBy('l.item_id', 'items.code', 'items.name', 'items.kind')
            ->selectRaw('l.item_id, items.code, items.name, items.kind, SUM(l.qty) qty, SUM(l.amount) amount')->orderByDesc('amount')->limit(5)->get();

        return [
            'daily' => $daily,
            'top' => $top->map(fn ($r) => ['id' => $r->item_id, 'label' => "[{$r->code}] {$r->name}", 'service' => $r->kind === 'service', 'qty' => (float) $r->qty, 'amount' => (float) $r->amount]),
        ];
    }

    /**
     * Komisi mekanik and laba bersih (after commission, Biaya Operasional and salaries) for a period or a whole calendar month, which Laba Rugi
     * can work out; null for any other range, and for who may not read reports.
     */
    private function bottomLine(Request $request, Company $company, $period, ?string $from, ?string $to): array
    {
        $code = Scope::figuresCode($period, $from, $to);
        $pnl = $code && Access::allows($request->user(), $company, 'reports') ? app(Figures::class)->pnl(Company::WORKSHOP, $code) : null;
        if (! $pnl) {
            return ['commission' => null, 'net' => null];
        }

        return [
            'commission' => round(collect($pnl['beban'])->filter(fn ($l) => str_starts_with($l[0], 'Komisi'))->sum(1)),
            'net' => round(collect($pnl['pendapatan'])->sum(1) - collect($pnl['hpp'])->sum(1) - collect($pnl['beban'])->sum(1)),
        ];
    }
}
