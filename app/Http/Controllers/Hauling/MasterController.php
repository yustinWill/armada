<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\ChangeLog;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Place;
use App\Models\Hauling\Rate;
use App\Models\Hauling\Route;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Hauling\Wage;
use App\Services\Hauling\FuelStandards;
use App\Support\BusinessTime;
use App\Support\TableQuery;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Hauling masters: trucks, routes with their wages, pits and port, customer rates, and the hauling settings. */
class MasterController extends Controller
{
    private function options(): array
    {
        return [
            'partners' => Contact::role('partner')->orderBy('code')->get()->map->option(),
            'customers' => Contact::role('customer')->orderBy('code')->get()->map->option(),
            'trucks' => Truck::with('partner')->orderBy('code')->get()->map(fn ($t) => ['value' => $t->id, 'label' => $t->label]),
            'places' => Place::orderBy('code')->get()->map(fn ($p) => ['value' => $p->id, 'label' => $p->label, 'kind' => $p->kind]),
        ];
    }

    private function unique(string $table, Company $company, ?int $ignore = null)
    {
        return Rule::unique($table, 'code')->where('company_id', $company->id)->ignore($ignore);
    }

    // ---- trucks

    public function trucks(Request $request, Company $company)
    {
        $query = Truck::with('partner')->withCount(['trips' => fn ($q) => $q->where('status', 'done')])
            ->withSum(['trips' => fn ($q) => $q->where('status', 'done')], 'income')
            ->when($request->query('own') === '1', fn ($q) => $q->whereNull('partner_id'))
            ->when($request->query('own') === '0', fn ($q) => $q->whereNotNull('partner_id'));

        return Inertia::render('hauling/masters/trucks', [
            'trucks' => TableQuery::paginate($query, $request, ['code', 'plate', 'model'], ['code', 'trips_count', 'leasing_left'], 'code', 'asc')
                ->through(fn (Truck $t) => $t->only('id', 'code', 'plate', 'model', 'tank_liters', 'partner_id', 'leasing_per_month', 'leasing_left', 'dp_per_month', 'dp_left', 'active') + [
                    'partner' => $t->partner?->name, 'inService' => $t->in_service_on?->toDateString(),
                    'inServiceLabel' => $t->in_service_on?->translatedFormat('M Y'), 'age' => $t->in_service_on?->diffForHumans(syntax: CarbonInterface::DIFF_ABSOLUTE),
                    'trips' => $t->trips_count, 'income' => (float) $t->trips_sum_income,
                ]),
            'filters' => $request->only('q', 'sort', 'dir', 'own'),
            'options' => fn () => $this->options(),
        ]);
    }

    public function saveTruck(Request $request, Company $company, ?Truck $truck = null)
    {
        $money = ['required', 'numeric', 'min:0'];
        $data = $request->validate([
            'code' => ['required', 'string', 'max:20', Rule::unique('trucks', 'code')->ignore($truck?->id)], // across every Hauling: a Bengkel job finds its truck by code
            'plate' => ['nullable', 'string', 'max:20'], 'model' => ['nullable', 'string', 'max:60'], 'tank_liters' => ['nullable', 'numeric', 'min:1', 'max:2000'],
            'partner_id' => ['nullable', Rule::exists('contacts', 'id')->where('is_partner', true)],
            'in_service_on' => ['nullable', 'date'], 'active' => ['boolean'],
            'leasing_per_month' => $money, 'leasing_left' => $money, 'dp_per_month' => $money, 'dp_left' => $money,
        ], [], ['code' => 'kode lambung', 'plate' => 'no. polisi', 'partner_id' => 'mitra', 'tank_liters' => 'kapasitas tangki']);
        $truck ? $truck->update($data) : Truck::create($data);

        return back()->with('success', "Truk {$data['code']} tersimpan.");
    }

    // ---- routes and wages

    public function routes(Request $request, Company $company)
    {
        return Inertia::render('hauling/masters/routes', [
            'routes' => Route::with('origin', 'destination', 'wages')->orderBy('code')->get()->map(fn (Route $r) => $r->only('id', 'code', 'origin_id', 'destination_id', 'km', 'standard_liters', 'default_wage') + [
                'way' => "{$r->origin->name} → {$r->destination->name}",
                'wages' => $r->wages->map(fn (Wage $w) => ['truck_id' => $w->truck_id, 'amount' => $w->amount])->values(),
            ]),
            'options' => $this->options(),
        ]);
    }

    /** A route: its terms, the trucks that run it and its trip log, and who changed it (user, 2026-11-13). */
    public function route(Company $company, Route $route)
    {
        $route->load('origin', 'destination', 'wages');
        $trips = Trip::with('truck', 'driver')->where('route_id', $route->id)->where('status', '!=', 'cancelled')->orderByDesc('date')->orderByDesc('number')->limit(300)->get();
        $done = Trip::where('route_id', $route->id)->where('status', 'done')
            ->selectRaw('truck_id, COUNT(*) trips, SUM(billed_kg) kg, SUM(income) income, SUM(wage) wages, MAX(date) last')->groupBy('truck_id')->get();
        $trucks = Truck::whereIn('id', $done->pluck('truck_id'))->get()->keyBy('id');

        return Inertia::render('hauling/masters/route', [
            'route' => $route->only('id', 'code', 'origin_id', 'destination_id', 'km', 'standard_liters', 'default_wage') + [
                'origin' => $route->origin->only('id', 'name'), 'destination' => $route->destination->only('id', 'name'),
                'way' => "{$route->origin->name} → {$route->destination->name}",
                'wages' => $route->wages->map(fn (Wage $w) => ['truck_id' => $w->truck_id, 'amount' => $w->amount])->values(),
            ],
            'byTruck' => $done->map(fn ($r) => [
                'id' => $r->truck_id, 'code' => $trucks[$r->truck_id]?->code ?? '–', 'trips' => (int) $r->trips, 'tonnes' => round($r->kg / 1000, 1),
                'income' => (float) $r->income, 'wages' => (float) $r->wages, 'last' => Carbon::parse($r->last)->translatedFormat('j M Y'),
            ])->sortByDesc('trips')->values(),
            'trips' => $trips->map(fn (Trip $t) => [
                'id' => $t->id, 'number' => $t->number, 'date' => $t->date->translatedFormat('j M Y'), 'truckId' => $t->truck_id, 'truck' => $t->truck->code,
                'driverId' => $t->driver_id, 'driver' => $t->driver?->name, 'status' => $t->status, 'tonnes' => round(($t->billed_kg ?? 0) / 1000, 2), 'income' => $t->income, 'wage' => $t->wage,
            ]),
            'history' => ChangeLog::history(Route::class, $route->id, [
                'code' => ['Kode', ''], 'km' => ['Jarak', 'km'], 'standard_liters' => ['Standar solar', 'L'], 'default_wage' => ['Upah standar', 'Rp'],
            ]),
            'options' => $this->options(),
        ]);
    }

    public function saveRoute(Request $request, Company $company, ?Route $route = null)
    {
        $own = fn (string $table) => Rule::exists($table, 'id')->where('company_id', $company->id);
        $data = $request->validate([
            'code' => ['required', 'string', 'max:30', $this->unique('hauling_routes', $company, $route?->id)],
            'origin_id' => ['required', $own('hauling_places')->where('kind', 'pit')],
            'destination_id' => ['required', $own('hauling_places')->where('kind', 'port')],
            'km' => ['required', 'numeric', 'min:1'], 'standard_liters' => ['required', 'numeric', 'min:1'], 'default_wage' => ['required', 'numeric', 'min:0'],
            'wages' => ['array'], 'wages.*.truck_id' => ['required', 'distinct', $own('trucks')], 'wages.*.amount' => ['required', 'numeric', 'min:0'],
        ], ['wages.*.truck_id.distinct' => 'Truk ini sudah ada di daftar upah.'],
            ['code' => 'kode', 'origin_id' => 'pit', 'destination_id' => 'pelabuhan', 'standard_liters' => 'standar solar', 'default_wage' => 'upah standar']);

        DB::transaction(function () use ($data, &$route) {
            $wages = $data['wages'] ?? [];
            unset($data['wages']);
            $route ? $route->update($data) : $route = Route::create($data);
            $route->wages()->delete();
            $route->wages()->createMany($wages);
        });

        return back()->with('success', "Rute {$data['code']} tersimpan.");
    }

    /** What Kalibrasi would set, without saving: per route the current and the measured standard (JSON for its dialog). */
    public function calibratePreview(Request $request, Company $company)
    {
        $data = $request->validate(['from' => ['nullable', 'date'], 'to' => ['nullable', 'date']]);
        if (empty($data['from']) || empty($data['to']) || $data['from'] > $data['to']) {
            return []; // no range yet (or a backwards one): nothing to preview
        }

        return array_values(collect(FuelStandards::calibrate($company->id, $data['from'], $data['to'], apply: false))->map(fn ($c, $code) => ['code' => $code] + $c)->all());
    }

    public function calibrate(Request $request, Company $company)
    {
        $data = $request->validate(['from' => ['required', 'date'], 'to' => ['required', 'date', 'after_or_equal:from'], 'routes' => ['nullable', 'array'], 'routes.*' => ['string']],
            [], ['from' => 'dari', 'to' => 'sampai', 'routes' => 'rute']);
        $changes = FuelStandards::calibrate($company->id, $data['from'], $data['to'], only: $data['routes'] ?? null);

        return back()->with($changes ? 'success' : 'error', $changes
            ? 'Standar solar diperbarui: '.collect($changes)->map(fn ($c, $code) => "{$code} ".(float) $c['old'].'→'.(float) $c['new'].' L')->implode(', ').'.'
            : 'Tidak ada rute yang diubah.');
    }

    // ---- pits and port

    public function places(Company $company)
    {
        return Inertia::render('hauling/masters/places', [
            'places' => Place::orderBy('kind')->orderBy('code')->get()->map(fn ($p) => $p->only('id', 'code', 'name', 'kind') + ['kindLabel' => Place::KINDS[$p->kind]]),
            'kinds' => collect(Place::KINDS)->map(fn ($label, $value) => compact('value', 'label'))->values(),
        ]);
    }

    /** A pit or port with the routes that start or end there, and how much each is used (user, 2026-11-13). */
    public function place(Company $company, Place $place)
    {
        $since = BusinessTime::today()->subDays(29)->toDateString();
        $routes = Route::with('origin', 'destination')->where(fn ($q) => $q->where('origin_id', $place->id)->orWhere('destination_id', $place->id))->orderBy('code')->get();
        $use = Trip::whereIn('route_id', $routes->pluck('id'))->where('status', 'done')
            ->selectRaw('route_id, COUNT(*) trips, SUM(billed_kg) kg, SUM(income) income, MAX(date) last,
                SUM(CASE WHEN date >= ? THEN 1 ELSE 0 END) trips30, SUM(CASE WHEN date >= ? THEN billed_kg ELSE 0 END) kg30', [$since, $since])
            ->groupBy('route_id')->get()->keyBy('route_id');

        return Inertia::render('hauling/masters/place', [
            'place' => $place->only('id', 'code', 'name', 'kind') + ['kindLabel' => Place::KINDS[$place->kind]],
            'routes' => $routes->map(function (Route $r) use ($place, $use) {
                $other = $r->origin_id === $place->id ? $r->destination : $r->origin;
                $u = $use[$r->id] ?? null;

                return $r->only('id', 'code', 'km', 'standard_liters', 'default_wage') + [
                    'other' => ['id' => $other->id, 'name' => $other->name, 'code' => $other->code],
                    'trips' => (int) ($u->trips ?? 0), 'tonnes' => round(($u->kg ?? 0) / 1000, 1), 'income' => (float) ($u->income ?? 0),
                    'trips30' => (int) ($u->trips30 ?? 0), 'tonnes30' => round(($u->kg30 ?? 0) / 1000, 1),
                    'last' => $u?->last ? Carbon::parse($u->last)->translatedFormat('j M Y') : null,
                ];
            })->values(),
        ]);
    }

    public function savePlace(Request $request, Company $company, ?Place $place = null)
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:20', $this->unique('hauling_places', $company, $place?->id)],
            'name' => ['required', 'string', 'max:100'], 'kind' => ['required', Rule::in(array_keys(Place::KINDS))],
        ], [], ['code' => 'kode', 'name' => 'nama', 'kind' => 'jenis']);
        $place ? $place->update($data) : Place::create($data);

        return back()->with('success', "{$data['name']} tersimpan.");
    }

    // ---- customer rates

    public function saveRate(Request $request, Company $company, ?Rate $rate = null)
    {
        $data = $request->validate([
            'customer_id' => ['required', Rule::exists('contacts', 'id')->where('is_customer', true)],
            'valid_from' => ['required', 'date', Rule::unique('hauling_rates')->where('customer_id', $request->integer('customer_id'))->ignore($rate?->id)],
            'rate_ton_km' => ['required', 'numeric', 'min:1'],
            'weight_basis' => ['required', Rule::in(array_keys(Rate::BASES))],
            'shrink_tolerance_pct' => ['required', 'numeric', 'min:0', 'max:100'],
        ], ['valid_from.unique' => 'Pelanggan ini sudah punya tarif mulai tanggal itu.'],
            ['customer_id' => 'pelanggan', 'valid_from' => 'berlaku mulai', 'rate_ton_km' => 'tarif', 'weight_basis' => 'berat ditagih', 'shrink_tolerance_pct' => 'toleransi susut']);
        $data['shrink_tolerance_pct'] /= 100; // entered as %
        $rate ? $rate->update($data) : Rate::create($data);

        return back()->with('success', 'Tarif tersimpan; berlaku untuk surat tugas mulai tanggal itu.');
    }

    // ---- settings

    public function settings(Company $company)
    {
        $s = Setting::for($company->id);

        return Inertia::render('hauling/masters/settings', ['settings' => [
            'advance_pct' => $s->advance_pct * 100, 'fuel_tolerance_pct' => $s->fuel_tolerance_pct * 100, 'fuel_tolerance_liters' => $s->fuel_tolerance_liters,
            'fuel_price_port' => $s->fuel_price_port, 'fuel_price_wsta' => $s->fuel_price_wsta,
        ], 'history' => self::settingsHistory($s)]);
    }

    public function saveSettings(Request $request, Company $company)
    {
        $data = $request->validate([
            'advance_pct' => ['required', 'numeric', 'min:0', 'max:100'], 'fuel_tolerance_pct' => ['required', 'numeric', 'min:0', 'max:100'], 'fuel_tolerance_liters' => ['required', 'numeric', 'min:0', 'max:500'],
            'fuel_price_port' => ['required', 'numeric', 'min:0'], 'fuel_price_wsta' => ['required', 'numeric', 'min:0'],
        ], [], ['advance_pct' => 'uang jalan', 'fuel_tolerance_pct' => 'toleransi solar', 'fuel_tolerance_liters' => 'toleransi solar per ritase', 'fuel_price_port' => 'harga solar pelabuhan', 'fuel_price_wsta' => 'harga solar WSTA']);
        $data['advance_pct'] /= 100;
        $data['fuel_tolerance_pct'] /= 100;
        Setting::for($company->id)->update($data);

        return back()->with('success', 'Pengaturan tersimpan; berlaku untuk surat tugas dan klaim berikutnya.');
    }

    /** Who changed which setting, from what to what (its Riwayat Perubahan rows; user, 2026-11-13). */
    private static function settingsHistory(Setting $s): array
    {
        return ChangeLog::history(Setting::class, $s->id, [
            'advance_pct' => ['Uang jalan', '%'], 'fuel_tolerance_pct' => ['Toleransi solar', '%'], 'fuel_tolerance_liters' => ['Toleransi solar per ritase', 'L'],
            'fuel_price_port' => ['Harga solar pelabuhan', 'Rp'], 'fuel_price_wsta' => ['Harga solar tangki WSTA', 'Rp'],
        ]);
    }
}
