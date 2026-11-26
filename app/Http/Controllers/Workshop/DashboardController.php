<?php

namespace App\Http\Controllers\Workshop;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Deduction;
use App\Models\Hauling\Expense;
use App\Models\Item;
use App\Models\Workshop\WorkOrder;
use App\Models\Workshop\WorkOrderLine;
use App\Services\Workshop\Commissions;
use App\Services\Workshop\MechanicStatus;
use App\Support\BusinessTime;
use App\Support\Scope;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** Bengkel WSTA's Dasbor: what is in the workshop now, each mechanic's status, this period's sales and part margin, receivables, stock to reorder. */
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
        $credit = WorkOrder::unpaid()->get()->sum(fn ($wo) => $wo->total - $wo->paid);
        $onHand = 'COALESCE((SELECT SUM(qty) FROM stock_movements m WHERE m.item_id = items.id), 0)';

        return Inertia::render('workshop/dashboard', [
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            'kpis' => [
                'open' => $open->count(), 'working' => $open->filter(fn ($wo) => $wo->mechanics->isNotEmpty())->count(),
                'sales' => (float) (clone $done)->sum('total'), 'orders' => (clone $done)->count(), 'services' => (float) (clone $done)->sum('service_total'),
                'partSales' => $known->sum('amount'), 'partMargin' => $known->sum('amount') ? ($known->sum('amount') - $known->sum(fn ($l) => $l->qty * $l->unit_cost)) / $known->sum('amount') : null,
                'credit' => $credit, 'potong' => (float) Deduction::open()->sum('amount'),
                'lowStock' => Item::where('kind', '!=', 'service')->whereRaw("{$onHand} <= items.min_stock")->count(),
                'zeroLines' => $zero->count(), 'zeroSales' => $zero->sum('amount'),
                // work billed to Hauling in the scope: Bengkel's revenue and Hauling's cost, eliminated in the combined Laba Rugi
                'toHauling' => $from ? (float) Expense::withoutGlobalScopes()->whereIn('company_id', Company::where('code', Company::HAULING)->select('id'))->whereNotNull('work_order_id')->whereBetween('date', [$from, $to])->sum('amount') : 0.0,
            ],
            'inWorkshop' => $open->map(fn (WorkOrder $wo) => [
                'id' => $wo->id, 'vehicle' => $wo->vehicle->code, 'complaint' => $wo->complaint, 'inAt' => BusinessTime::iso($wo->in_at),
                'mechanics' => $wo->mechanics->pluck('name'),
            ]),
            'zeroCost' => Item::where('kind', '!=', 'service')->whereRaw('COALESCE((SELECT SUM(value) FROM stock_movements m WHERE m.item_id = items.id), 0) = 0')
                ->withSum('movements as on_hand', 'qty')->withSum(['movements as sold' => fn ($q) => $q->where('source', 'work_order')], 'qty')
                ->orderBy('sold')->limit(8)->get()
                ->map(fn (Item $i) => ['id' => $i->id, 'label' => $i->label, 'onHand' => (float) $i->on_hand, 'sold' => 0 - (float) $i->sold, 'price' => $i->sell_price]),
            'itemsUrl' => route('shared.items.index'),
            'mechanics' => MechanicStatus::all($company->id),
        ]);
    }
}
