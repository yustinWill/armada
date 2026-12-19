<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Setting;
use App\Models\Hauling\TankCheck;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Period;
use App\Models\Workshop\WorkOrder;
use App\Services\Hauling\FuelBalance;
use App\Services\Hauling\Productivity;
use App\Services\Hauling\TruckProfit;
use App\Services\Hauling\TruckStatus;
use App\Services\Hauling\TruckStory;
use App\Services\Owner\Figures;
use App\Support\Access;
use App\Support\BusinessTime;
use App\Support\Scope;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;

/**
 * One truck (user, 2026-10-31): its status now, profit and costs per period, workshop cost and work per month (all time),
 * and for the scope picked as on the Dasbor its trips, drivers, routes, workshop jobs and fuel claims.
 */
class TruckController extends Controller
{
    /**
     * Kinerja Truk (user, 2026-11-26: one page for what Status Truk, Laba per Truk and the owner's Laba per Truk each showed):
     * the whole fleet now, one tile per truck; its profit per truck for the scope picked, with each truck's costs, routes and trips;
     * and every period since the data began. The profit views are only sent to who may read reports.
     */
    public function status(Request $request, Company $company)
    {
        [$view, $period, $from, $to] = Scope::read($request, 'month', first: fn () => Trip::where('status', 'done')->min('date'));
        $rows = $from ? ($period ? TruckProfit::forPeriod($period) : TruckProfit::forRange($company->id, $from, $to)) : collect();
        $costs = Access::allows($request->user(), $company, 'reports');

        return Inertia::render('hauling/trucks/status', [
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            'trucks' => TruckStatus::all($rows, $costs),
            'tolerance' => (float) Setting::for($company->id)->fuel_tolerance_pct,
            'status' => $request->query('status'),
            'sortBy' => $request->query('urut'),
            'profit' => $costs ? $this->profitViews($company, $rows, $from, $to) : null,
        ]);
    }

    /** What the Laba and Seumur hidup tabs show: a row per truck with its routes, its trips in the scope, every period's profit, who is in the workshop now. */
    private function profitViews(Company $company, $rows, ?string $from, ?string $to): array
    {
        $figures = app(Figures::class);
        $lifetime = $figures->truckLifetime($company->code);
        $label = $figures->periods()->pluck('label', 'value');
        $routes = $from ? Productivity::routesByTruckIn($company->id, $from, $to) : collect();
        $latest = Period::where('starts_on', '<=', BusinessTime::today()->toDateString())->orderByDesc('starts_on')->first();

        return [
            'rows' => $rows->values()->map(fn ($r) => $r + ['routes' => $routes[$r['truck_id']] ?? []]),
            // truck × day, for the Hari per truk tab
            'fleet' => $from && $rows->isNotEmpty() ? TruckStory::grid($company->id, $rows, $from, $to) : [],
            'lifetime' => $lifetime->values(),
            'lifeColumns' => collect(array_keys($lifetime->first()['profits'] ?? []))->map(fn ($code) => ['code' => $code, 'name' => explode(' · ', (string) ($label[$code] ?? $code))[0]])->values(),
            // each truck's trips in the scope, for its row's drill-down (the same trips TruckProfit sums)
            'tripsByTruck' => $from ? Trip::with('route')->where('status', 'done')->whereBetween('date', [$from, $to])->orderBy('date')->get()
                ->groupBy('truck_id')->map(fn ($trips) => $trips->map(fn (Trip $t) => [
                    'id' => $t->id, 'number' => $t->number, 'date' => $t->date->translatedFormat('j M'), 'route' => $t->route?->code,
                    'tonnes' => round(($t->billed_kg ?? 0) / 1000, 2), 'income' => $t->income, 'wage' => $t->wage,
                ])->values()) : (object) [],
            // only while the scope reaches the newest period: an older one is already billed
            'inWorkshop' => $latest && $to && $to >= $latest->starts_on->toDateString() ? $figures->inWorkshop() : (object) [],
        ];
    }

    public function show(Request $request, Company $company, Truck $truck)
    {
        [$view, $period, $from, $to] = Scope::read($request, 'month', first: fn () => Trip::where('status', 'done')->min('date'));
        $in = fn ($q) => $from ? $q->whereBetween('date', [$from, $to]) : $q->whereRaw('1 = 0');
        $trips = $in(Trip::with('route.origin', 'route.destination', 'driver', 'fuelClaim')->where('truck_id', $truck->id)->where('status', '!=', 'cancelled'))
            ->orderByDesc('date')->orderByDesc('number')->get();
        $done = $trips->where('status', 'done');
        $routeName = fn (Trip $t) => "{$t->route->origin->name} → {$t->route->destination->name}";
        $sum = fn ($rows) => ['trips' => $rows->count(), 'tonnes' => $rows->sum('billed_kg') / 1000, 'income' => $rows->sum('income'), 'wages' => $rows->sum('wage')];

        // the workshop's own rows (vehicle, items, mechanics): without the company scope, which here is Hauling's
        $vehicles = fn ($q) => $q->withoutGlobalScopes();
        $jobs = WorkOrder::withoutGlobalScopes()->with(['lines.item' => $vehicles, 'mechanics' => $vehicles])
            ->whereHas('company', fn ($q) => $q->where('kind', Company::WORKSHOP))
            ->whereHas('vehicle', fn ($q) => $vehicles($q)->where('type', 'internal')->where('code', $truck->code))
            ->whereNull('source')->where(fn ($q) => $q->whereNull('out_at')->orWhere(fn ($q) => $in($q)))
            ->orderByDesc('in_at')->get();
        $outside = $in(Expense::where('truck_id', $truck->id)->where('kind', 'workshop')->whereNull('work_order_id'))->orderByDesc('date')->get();
        $claims = $in(FuelClaim::where('truck_id', $truck->id))->with('driver')->withCount('trips')->orderBy('date')->get();
        $setting = Setting::for($company->id);

        $periods = Period::where('starts_on', '<=', BusinessTime::today())->orderBy('starts_on')->get();
        $twins = FuelClaim::sameDay($claims);
        $tank = $from ? FuelBalance::events($truck, $to) : collect();
        $before = $tank->where('date', '<', $from);
        $rows = $from ? ($period ? TruckProfit::forPeriod($period) : TruckProfit::forRange($company->id, $from, $to)) : collect();

        return Inertia::render('hauling/trucks/show', [
            'truck' => [
                'id' => $truck->id, 'code' => $truck->code, 'plate' => $truck->plate, 'model' => $truck->model, 'partner' => $truck->partner?->name,
                'own' => $truck->isOwn(), 'active' => $truck->active, 'inService' => $truck->in_service_on?->translatedFormat('M Y'),
                'leasing' => $truck->leasing_per_month, 'leasingLeft' => $truck->leasing_left, 'dp' => $truck->dp_per_month, 'dpLeft' => $truck->dp_left,
                'tankLiters' => $truck->tank_liters, 'age' => $truck->in_service_on ? self::age($truck->in_service_on) : null,
            ],
            'status' => collect(TruckStatus::all(collect()))->firstWhere('id', $truck->id),
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            'tolerance' => (float) Setting::for($company->id)->fuel_tolerance_pct,
            'kpis' => $sum($done) + ['profit' => $rows[$truck->id]['profit'] ?? null],
            // why it made or lost money, and what happened day by day (user, 2026-11-24)
            'story' => $from ? TruckStory::explain($truck, $rows, TruckStory::days($company->id, $from, $to, collect([$truck]))[$truck->id], $from, $to)
                + ['events' => TruckStory::events($truck, $from, $to)] : null,
            // all time, one entry per started period: what the truck kept and where its money went; `picked` = inside the scope picked
            'byPeriod' => $periods->map(fn (Period $p) => ['id' => $p->id, 'name' => $p->name, 'picked' => $from && $p->starts_on->toDateString() <= $to && $p->ends_on->toDateString() >= $from] + collect(TruckProfit::forPeriod($p)[$truck->id] ?? [])
                ->only('income', 'wages', 'fuel', 'workshop', 'other', 'leasing', 'profit')->all())->values(),
            'byMonth' => $this->byMonth($truck, $from, $to),
            'trips' => $trips->map(fn (Trip $t) => [
                'id' => $t->id, 'number' => $t->number, 'date' => $t->date->translatedFormat('j M Y'), 'status' => $t->status, 'route' => $routeName($t), 'routeId' => $t->route_id,
                'driver' => $t->driver->name, 'driverId' => $t->driver_id, 'tonnes' => $t->billed_kg / 1000, 'income' => $t->income, 'wage' => $t->wage, 'claim' => $t->fuelClaim?->number, 'claimId' => $t->fuel_claim_id,
            ])->values(),
            'drivers' => $done->groupBy('driver_id')->map(fn ($rows) => ['id' => $rows->first()->driver_id, 'name' => $rows->first()->driver->name] + $sum($rows))->sortByDesc('trips')->values(),
            'routes' => $done->groupBy('route_id')->map(fn ($rows) => ['id' => $rows->first()->route_id, 'name' => $routeName($rows->first())] + $sum($rows))->sortByDesc('trips')->values(),
            'jobs' => $jobs->map(fn (WorkOrder $wo) => [
                'id' => $wo->id, 'company' => Company::cached($wo->company_id)->code, 'number' => $wo->number, 'in' => BusinessTime::iso($wo->in_at), 'out' => $wo->date?->translatedFormat('j M Y'),
                'complaint' => $wo->complaint, 'mechanics' => $wo->mechanics->pluck('name')->join(', '), 'total' => $wo->total,
                'lines' => $wo->lines->map(fn ($l) => ['item' => $l->item->label, 'qty' => $l->qty, 'amount' => $l->amount])->values(),
            ])->values(),
            'outside' => $outside->map(fn (Expense $e) => ['number' => $e->number, 'date' => $e->date->translatedFormat('j M Y'), 'note' => $e->note, 'amount' => $e->amount])->values(),
            // the estimated fuel in the tank through the scope, carried from before it
            'tank' => [
                'capacity' => $truck->tank_liters,
                'opening' => $before->last()['balance'] ?? 0,
                'unclaimed' => $from ? Trip::where('truck_id', $truck->id)->where('status', '!=', 'cancelled')->whereNull('fuel_claim_id')->whereNull('source')->where('date', '<=', $to)->count() : 0,
                'removed' => TankCheck::onlyTrashed()->with('remover')->where('truck_id', $truck->id)->latest('deleted_at')->get()
                    ->map(fn (TankCheck $c) => "{$c->date->translatedFormat('j M Y')}: ".number_format($c->liters, 0, ',', '.')." L, dihapus {$c->remover?->name} ".BusinessTime::day($c->deleted_at).'')->values(),
                'rows' => $tank->slice($before->count())->map(fn ($e) => ['date' => Carbon::parse($e['date'])->translatedFormat('j M')] + $e)->values(),
            ],
            'claims' => $claims->map(fn (FuelClaim $c) => ['twins' => $twins[$c->id] ?? []] + [
                'id' => $c->id, 'number' => $c->number, 'date' => $c->date->translatedFormat('j M'), 'driver' => $c->driver?->name, 'driverId' => $c->driver_id, 'liters' => $c->liters(),
                'standard' => $c->standard_liters, 'variance' => $c->variance(), 'over' => $c->isOver($setting), 'amount' => $c->amount, 'status' => $c->status,
            ])->values(),
        ]);
    }

    /** Cek tangki: the litres read in the tank; the estimate continues from it. */
    public function storeCheck(Request $request, Company $company, Truck $truck)
    {
        $data = $request->validate([
            'date' => ['required', 'date', 'before_or_equal:'.BusinessTime::today()->toDateString()],
            'liters' => ['required', 'numeric', 'min:0', $truck->tank_liters ? "max:{$truck->tank_liters}" : 'max:2000'],
            'note' => ['required', 'string', 'max:255'],
        ], [], ['date' => 'tanggal', 'liters' => 'liter di tangki', 'note' => 'alasan']);
        TankCheck::create($data + ['company_id' => $company->id, 'truck_id' => $truck->id, 'created_by' => $request->user()->id]);

        return back()->with('success', "Cek tangki {$truck->code} tercatat; estimasi lanjut dari ".number_format($data['liters'], 0, ',', '.').' L.');
    }

    /** A check recorded by mistake: kept on record with who removed it, no longer in the estimate. */
    public function destroyCheck(Request $request, Company $company, Truck $truck, TankCheck $check)
    {
        abort_unless($check->truck_id === $truck->id, 404);
        $check->update(['deleted_by' => $request->user()->id]);
        $check->delete();

        return back()->with('success', 'Cek tangki dihapus.');
    }

    /** Per month since the first trip: rit and tonnes (done trips), and workshop cost (WSTA bills and outside workshops); `picked` = a month the scope touches. */
    private function byMonth(Truck $truck, ?string $from, ?string $to): array
    {
        $month = fn ($rows, string $date) => $rows->groupBy(fn ($r) => substr((string) $r->{$date}, 0, 7));
        $trips = $month(Trip::where('truck_id', $truck->id)->where('status', 'done')->get(['date', 'billed_kg']), 'date');
        $costs = $month(Expense::where('truck_id', $truck->id)->where('kind', 'workshop')->get(['date', 'amount', 'work_order_id']), 'date');
        $keys = $trips->keys()->merge($costs->keys())->unique()->sort()->values();
        if ($keys->isEmpty()) {
            return [];
        }

        // every month in between, so a month without work shows as a gap rather than disappearing
        $months = collect();
        for ($m = Carbon::parse($keys->first().'-01'); $m->format('Y-m') <= $keys->last(); $m->addMonth()) {
            $months->push($m->format('Y-m'));
        }

        return $months->map(fn ($key) => [
            'month' => Carbon::parse("{$key}-01")->translatedFormat('M y'), 'from' => "{$key}-01", 'to' => Carbon::parse("{$key}-01")->endOfMonth()->toDateString(),
            'picked' => $from && $key >= substr($from, 0, 7) && $key <= substr($to, 0, 7),
            'trips' => isset($trips[$key]) ? $trips[$key]->count() : 0,
            'tonnes' => isset($trips[$key]) ? round($trips[$key]->sum('billed_kg') / 1000, 1) : 0,
            'wsta' => isset($costs[$key]) ? $costs[$key]->whereNotNull('work_order_id')->sum('amount') : 0,
            'outside' => isset($costs[$key]) ? $costs[$key]->whereNull('work_order_id')->sum('amount') : 0,
        ])->all();
    }

    /** "2 th 8 bln" in service, for the spec card. */
    private static function age(CarbonInterface $since): string
    {
        // calendar dates on both sides: the date column is UTC midnight, today is WITA midnight, 8 h apart
        $m = (int) Carbon::parse($since->toDateString())->diffInMonths(Carbon::parse(BusinessTime::today()->toDateString()));

        return trim((intdiv($m, 12) ? intdiv($m, 12).' th ' : '').($m % 12 ? ($m % 12).' bln' : ($m < 12 ? 'baru' : '')));
    }
}
