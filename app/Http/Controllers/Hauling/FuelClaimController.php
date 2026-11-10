<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Support\Feed;
use App\Support\Scope;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/**
 * Klaim Solar: a driver claims fuel for one or more trips; the claim is compared with the routes' standard liters.
 * Over the tolerance the admin approves it anyway or deducts the excess from the driver's next slip (a potong).
 */
class FuelClaimController extends Controller
{
    public function index(Request $request, Company $company)
    {
        $tab = in_array($request->query('tab'), ['pending', 'approved', 'deducted', 'all'], true) ? $request->query('tab') : 'pending';
        [$view, $period, $from, $to] = Scope::read($request, 'all');
        $s = Setting::for($company->id);
        $query = FuelClaim::with('truck', 'driver')->withCount('trips')
            ->when($tab !== 'all', fn ($q) => $q->where('status', $tab))
            ->when($from, fn ($q) => $q->whereBetween('date', [$from, $to]))
            ->when($request->boolean('over'), fn ($q) => $q->whereRaw('(port_liters + wsta_liters) > standard_liters * ?', [1 + $s->fuel_tolerance_pct]));

        $page = TableQuery::paginate($query, $request, ['number', 'truck.code', 'driver.name'], ['date', 'amount', 'number'], 'date');
        $twins = FuelClaim::sameDay($page->getCollection());

        return Inertia::render('hauling/fuel-claims/index', [
            'claims' => $page->through(fn (FuelClaim $c) => [
                'id' => $c->id, 'number' => $c->number, 'date' => $c->date->toDateString(), 'dateLabel' => $c->date->translatedFormat('j M'),
                'truckId' => $c->truck_id, 'truck' => $c->truck->code, 'driverId' => $c->driver_id, 'driver' => $c->driver->name,
                'trips' => $c->trips_count, 'portLiters' => $c->port_liters, 'wstaLiters' => $c->wsta_liters, 'liters' => $c->liters(),
                'standard' => $c->standard_liters, 'variance' => $c->variance(), 'over' => $c->isOver($s->fuel_tolerance_pct),
                'amount' => $c->amount, 'excess' => $c->excessAmount($s->fuel_tolerance_pct), 'status' => $c->status, 'note' => $c->note,
                'twins' => $twins[$c->id] ?? [],
            ]),
            'bulk' => $tab === 'pending' ? $this->bulk($from, $to, $s->fuel_tolerance_pct) : null,
            'counts' => FuelClaim::selectRaw("SUM(status = 'pending') pending, SUM(status = 'approved') approved, SUM(status = 'deducted') deducted")->first(),
            'filters' => $request->only('tab', 'q', 'sort', 'dir', 'over', 'view', 'period', 'from', 'to') + ['tab' => $tab],
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            'settings' => ['tolerance' => $s->fuel_tolerance_pct, 'portPrice' => $s->fuel_price_port, 'wstaPrice' => $s->fuel_price_wsta],
            'options' => fn () => [
                'trucks' => Truck::with('partner')->where('active', true)->orderBy('code')->get()->map(fn ($t) => ['value' => $t->id, 'label' => $t->label]),
                'drivers' => Contact::role('driver')->orderBy('code')->get()->map(fn ($c) => ['value' => $c->id, 'label' => $c->label]),
            ],
        ]);
    }

    /** The calculation behind the claim's Selisih and its timeline: JSON for the side panel, else the claim's own page. */
    public function show(Request $request, Company $company, FuelClaim $claim)
    {
        $tolerance = Setting::for($company->id)->fuel_tolerance_pct;
        $data = $claim->load('truck', 'driver')->only('id', 'number', 'status') + [
            'truck' => $claim->truck->code, 'driver' => $claim->driver->name, 'date' => $claim->date->translatedFormat('j M Y'),
            'variance' => $claim->variance(), 'tolerance' => $tolerance,
        ] + $claim->explain($tolerance);
        if ($request->wantsJson()) {
            return $data;
        }

        return Inertia::render('hauling/fuel-claims/show', ['claim' => $data + [
            'truckId' => $claim->truck_id, 'portLiters' => $claim->port_liters, 'wstaLiters' => $claim->wsta_liters, 'liters' => $claim->liters(),
            'standard' => $claim->standard_liters, 'amount' => $claim->amount, 'excess' => $claim->excessAmount($tolerance), 'note' => $claim->note,
            'twins' => FuelClaim::sameDay([$claim])[$claim->id] ?? [],
        ]]);
    }

    /** The truck's finished trips a claim may cover: unclaimed, or already on this claim. JSON for the form. */
    public function trips(Request $request, Company $company)
    {
        return Trip::with('route')->where('truck_id', $request->integer('truck_id'))->where('status', 'done')->whereNull('source')
            ->where(fn ($q) => $q->whereNull('fuel_claim_id')->when($request->integer('claim_id'), fn ($q2, $id) => $q2->orWhere('fuel_claim_id', $id)))
            ->orderByDesc('date')->limit(40)->get()
            ->map(fn (Trip $t) => [
                'value' => $t->id, 'label' => "{$t->number} · {$t->date->translatedFormat('j M')} · {$t->route->code}",
                'standard' => $t->standard_liters, 'driverId' => $t->driver_id, 'portLiters' => $t->port_liters, 'portAmount' => $t->port_fuel_amount,
                'onClaim' => $request->integer('claim_id') !== 0 && $t->fuel_claim_id === $request->integer('claim_id'),
            ]);
    }

    private function validated(Request $request, Company $company, ?FuelClaim $claim = null): array
    {
        $data = $request->validate([
            'date' => ['required', 'date'],
            'truck_id' => ['required', Rule::exists('trucks', 'id')->where('company_id', $company->id)],
            'driver_id' => ['required', Rule::exists('contacts', 'id')->where('is_driver', true)],
            'trip_ids' => ['required', 'array', 'min:1'],
            'trip_ids.*' => [Rule::exists('hauling_trips', 'id')->where('company_id', $company->id)->where('truck_id', $request->integer('truck_id'))->where('status', 'done')->whereNull('source')
                ->where(fn ($q) => $q->whereNull('fuel_claim_id')->when($claim, fn ($q2) => $q2->orWhere('fuel_claim_id', $claim->id)))],
            'port_liters' => ['required', 'numeric', 'min:0'],
            'wsta_liters' => ['required', 'numeric', 'min:0'],
            'note' => ['nullable', 'string', 'max:255'],
        ], ['trip_ids.*.exists' => 'Ritase ini bukan milik truk itu atau sudah punya klaim.'],
            ['date' => 'tanggal', 'truck_id' => 'truk', 'driver_id' => 'sopir', 'trip_ids' => 'ritase', 'port_liters' => 'liter pelabuhan', 'wsta_liters' => 'liter WSTA']);
        abort_if($data['port_liters'] + $data['wsta_liters'] <= 0, 422, 'Isi jumlah liter.');

        return $data;
    }

    public function store(Request $request, Company $company)
    {
        $claim = FuelClaim::record($this->validated($request, $company), $company->id);
        Feed::claimOver($claim, Setting::for($company->id)->fuel_tolerance_pct);

        return back()->with('success', "Klaim {$claim->number} dicatat: ".sprintf('%+.0f%%', $claim->variance() * 100).' dari standar.');
    }

    public function update(Request $request, Company $company, FuelClaim $claim)
    {
        abort_unless($claim->status === 'pending', 409, 'Klaim yang sudah diputuskan tidak bisa diubah.');
        $claim = FuelClaim::record($this->validated($request, $company, $claim), $company->id, $claim);
        Feed::claimOver($claim, Setting::for($company->id)->fuel_tolerance_pct);

        return back()->with('success', "Klaim {$claim->number} diperbarui.");
    }

    public function approve(Company $company, FuelClaim $claim)
    {
        abort_unless($claim->status === 'pending', 409);
        $claim->approve();

        return back()->with('success', "Klaim {$claim->number} disetujui.");
    }

    /**
     * The claims "Setujui semua" may approve in one go: pending, within tolerance, in the period shown, and with no other
     * claim for the truck that day (a possible double entry is left to be looked at one by one).
     */
    private function bulk(?string $from, ?string $to, float $tolerance): array
    {
        $within = FuelClaim::where('status', 'pending')->when($from, fn ($q) => $q->whereBetween('date', [$from, $to]))
            ->whereRaw('(port_liters + wsta_liters) <= standard_liters * ?', [1 + $tolerance])->get(['id', 'truck_id', 'date', 'amount']);
        $twins = FuelClaim::sameDay($within);
        $ok = $within->reject(fn (FuelClaim $c) => isset($twins[$c->id]));

        return ['ids' => $ok->pluck('id')->values(), 'amount' => $ok->sum('amount'), 'twins' => count($twins)];
    }

    /** "Setujui semua": approves the ids the page listed, re-checked here, so nothing changed since the page loaded slips in. */
    public function approveMany(Request $request, Company $company)
    {
        $ids = $request->validate(['ids' => ['required', 'array'], 'ids.*' => ['integer']])['ids'];
        $tolerance = Setting::for($company->id)->fuel_tolerance_pct;
        $allowed = $this->bulk(null, null, $tolerance)['ids']->intersect($ids);
        $claims = FuelClaim::whereIn('id', $allowed)->get();
        DB::transaction(fn () => $claims->each->approve());

        return back()->with('success', "{$claims->count()} klaim disetujui.");
    }

    public function deduct(Company $company, FuelClaim $claim)
    {
        $tolerance = Setting::for($company->id)->fuel_tolerance_pct;
        abort_unless($claim->status === 'pending' && $claim->excessAmount($tolerance) > 0, 409);
        $claim->deductExcess($tolerance);

        return back()->with('success', "Kelebihan klaim {$claim->number} dipotong dari slip sopir berikutnya.");
    }
}
