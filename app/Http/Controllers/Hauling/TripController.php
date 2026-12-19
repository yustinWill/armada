<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Rate;
use App\Models\Hauling\Route;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Hauling\Wage;
use App\Support\Access;
use App\Support\BusinessTime;
use App\Support\Feed;
use App\Support\Scope;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/**
 * Surat Tugas & Ritase: issue a Surat Tugas (the driver gets the advance), print it, then enter the weighbridge
 * results when the truck is back; the trip then earns its income (Trip::issue / Trip::snapshot / Trip saving).
 */
class TripController extends Controller
{
    public function index(Request $request, Company $company)
    {
        $tab = in_array($request->query('tab'), ['open', 'done', 'all'], true) ? $request->query('tab') : 'open';
        [$view, $period, $from, $to] = Scope::read($request, 'all');
        $query = Trip::with('truck', 'driver', 'route', 'customer')
            ->when($tab !== 'all', fn ($q) => $q->where('status', $tab))
            ->when($from, fn ($q) => $q->whereBetween('date', [$from, $to]));

        return Inertia::render('hauling/trips/index', [
            'trips' => TableQuery::paginate($query, $request, ['number', 'do_number', 'truck.code', 'driver.code', 'driver.name', 'route.code', 'customer.name'], ['date', 'number', 'income', 'destination_kg'], 'date')
                ->through(fn (Trip $t) => [
                    'id' => $t->id, 'number' => $t->number, 'date' => $t->date->toDateString(), 'dateLabel' => $t->date->translatedFormat('j M'),
                    'truckId' => $t->truck_id, 'truck' => $t->truck->code, 'driverId' => $t->driver_id, 'driver' => $t->driver->name,
                    'routeId' => $t->route_id, 'route' => $t->route->code, 'customerId' => $t->customer_id, 'customer' => $t->customer->name,
                    'doNumber' => $t->do_number, 'status' => $t->status, 'pitKg' => $t->pit_kg, 'destinationKg' => $t->destination_kg,
                    'shrink' => $t->shrinkPct(), 'shrinkTolerance' => $t->shrink_tolerance_pct, 'shrinkOver' => $t->isShrinkOver(),
                    'advance' => $t->advance, 'income' => $t->income,
                ]),
            // within the range on screen, so a tab's badge is what that tab lists
            'counts' => Trip::selectRaw("COALESCE(SUM(status = 'open'), 0) open, COALESCE(SUM(status = 'done'), 0) done, COUNT(*) total")
                ->when($from, fn ($q) => $q->whereBetween('date', [$from, $to]))->first(),
            'filters' => ['tab' => $tab, 'q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir')] + $request->only('view', 'period', 'from', 'to'),
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            'options' => fn () => $this->options($company),
        ]);
    }

    /** Everything the Surat Tugas form picks from, and what it needs to preview wage, advance and contract. */
    private function options(Company $company): array
    {
        return [
            'advancePct' => Setting::for($company->id)->advance_pct,
            'portPrice' => Setting::for($company->id)->fuel_price_port,
            'trucks' => Truck::with('partner')->where('active', true)->orderBy('code')->get()->map(fn ($t) => ['value' => $t->id, 'label' => $t->label]),
            'drivers' => Contact::role('driver')->orderBy('code')->get()->map->option(),
            // contacts are shared, so Bengkel's customers are customers too: list only those with a Hauling tarif (a trip
            // needs one; a new customer gets theirs on Tarif Pelanggan first)
            'customers' => Contact::role('customer')->whereIn('id', Rate::select('customer_id'))->orderBy('code')->get()->map->option(),
            'routes' => Route::with('origin', 'destination')->orderBy('code')->get()
                ->map(fn ($r) => ['value' => $r->id, 'label' => $r->label, 'km' => $r->km, 'standardLiters' => $r->standard_liters, 'defaultWage' => $r->default_wage]),
            'wages' => Wage::whereIn('route_id', Route::pluck('id'))->get()->map(fn ($w) => ['truck' => $w->truck_id, 'route' => $w->route_id, 'amount' => $w->amount]),
            'rates' => Rate::orderBy('valid_from')->get()->map(fn ($r) => [
                'customer' => $r->customer_id, 'from' => $r->valid_from->toDateString(), 'rate' => $r->rate_ton_km, 'basis' => Rate::BASES[$r->weight_basis],
            ]),
        ];
    }

    private function validated(Request $request, Company $company): array
    {
        $own = fn (string $table) => Rule::exists($table, 'id')->where('company_id', $company->id);

        return Arr::except($request->validate([
            'date' => ['required', 'date'],
            'truck_id' => ['required', $own('trucks')],
            'driver_id' => ['required', Rule::exists('contacts', 'id')->where('is_driver', true)],
            'route_id' => ['required', $own('hauling_routes')],
            'customer_id' => ['required', Rule::exists('contacts', 'id')->where('is_customer', true)],
            'do_number' => ['nullable', 'string', 'max:50'],
            'pit_kg' => ['nullable', 'numeric', 'min:1'],
            'files' => ['array'], 'files.*' => Attachment::RULES,
        ], [], ['date' => 'tanggal', 'truck_id' => 'truk', 'driver_id' => 'sopir', 'route_id' => 'rute', 'customer_id' => 'pelanggan', 'do_number' => 'no. DO', 'pit_kg' => 'netto tambang', 'files.*' => 'lampiran']), 'files');
    }

    /** Berangkat (pit admin): the surat tugas, its uang jalan, the pit netto and photos of the pit side. */
    public function store(Request $request, Company $company)
    {
        $trip = Trip::issue($this->validated($request, $company) + ['departed_by' => $request->user()->id]);
        Attachment::storeFor($trip, 'berangkat', $request->file('files', []), $request->user()->id);
        Feed::tripIssued($trip);

        return back()->with('success', "Surat tugas {$trip->number} dibuat. Uang jalan Rp ".number_format($trip->advance, 0, ',', '.').'.');
    }

    public function update(Request $request, Company $company, Trip $trip)
    {
        abort_unless($trip->status === 'open', 409, 'Hanya surat tugas yang belum selesai yang bisa diubah.');
        $data = $this->validated($request, $company);
        $trip->update($data + Trip::snapshot($data));
        Attachment::storeFor($trip, 'berangkat', $request->file('files', []), $request->user()->id);

        return back()->with('success', "Surat tugas {$trip->number} diperbarui.");
    }

    /**
     * Tiba (port admin): the destination netto, the fuel filled at the port and photos of that side; it closes the trip.
     * The pit netto is asked here only when Berangkat left it empty. Kepala may correct a finished Tiba until the trip is
     * on a fuel claim, slip or invoice (those used its numbers).
     */
    public function weigh(Request $request, Company $company, Trip $trip)
    {
        $correcting = $trip->status === 'done';
        abort_unless($trip->status === 'open' || ($correcting && Access::allows($request->user(), $company, 'approve')), 409, 'Tiba surat tugas ini sudah dicatat.');
        abort_if($correcting && ($trip->fuel_claim_id || $trip->slip_id || $trip->invoice_id), 409, 'Surat tugas ini sudah masuk klaim solar, slip atau tagihan; Tiba tidak bisa diubah lagi.');
        $data = $request->validate([
            'pit_kg' => [$trip->pit_kg === null ? 'required' : 'nullable', 'numeric', 'min:1'],
            'destination_kg' => ['required', 'numeric', 'min:1'],
            'port_liters' => ['nullable', 'numeric', 'min:0', 'required_with:port_fuel_amount'],
            'port_fuel_amount' => ['nullable', 'numeric', 'min:0', 'required_with:port_liters'],
            'files' => ['array'], 'files.*' => Attachment::RULES,
        ], [], ['pit_kg' => 'netto tambang', 'destination_kg' => 'netto tujuan', 'port_liters' => 'liter solar pelabuhan', 'port_fuel_amount' => 'nilai nota solar', 'files.*' => 'lampiran']);
        $trip->update(array_filter(Arr::except($data, 'files'), fn ($v) => $v !== null) + [
            'port_liters' => $data['port_liters'] ?? null, 'port_fuel_amount' => $data['port_fuel_amount'] ?? null,
            'arrived_by' => $request->user()->id, 'arrived_at' => now(),
        ]);
        Attachment::storeFor($trip, 'tiba', $request->file('files', []), $request->user()->id);
        Feed::tripArrived($trip, $correcting);

        return back()->with('success', "Timbangan {$trip->number} tersimpan; pendapatan Rp ".number_format($trip->income, 0, ',', '.').'.');
    }

    public function cancel(Company $company, Trip $trip)
    {
        abort_unless($trip->status === 'open', 409);
        $trip->update(['status' => 'cancelled']);
        Feed::tripCancelled($trip, auth()->user());

        return back()->with('success', "Surat tugas {$trip->number} dibatalkan. Uang jalan harus dikembalikan sopir.");
    }

    /** One surat tugas: the trip, its weights and money, and the documents it ended up on (fuel claim, slip, invoice). */
    public function show(Company $company, Trip $trip)
    {
        $trip->load('truck.partner', 'driver', 'route.origin', 'route.destination', 'customer', 'fuelClaim', 'slip', 'invoice', 'departer', 'arriver', 'attachments.uploader');
        $files = fn (string $side) => $trip->attachments->where('side', $side)->values()->map->row();
        $link = fn ($doc, string $route, string $param) => $doc ? ['id' => $doc->id, 'number' => $doc->number, 'href' => route($route, [$param => $doc->id])] : null;

        return Inertia::render('hauling/trips/show', ['portPrice' => Setting::for($company->id)->fuel_price_port, 'trip' => [
            'id' => $trip->id, 'number' => $trip->number, 'date' => $trip->date->translatedFormat('j M Y'), 'status' => $trip->status,
            'truck' => ['id' => $trip->truck_id, 'code' => $trip->truck->code, 'plate' => $trip->truck->plate, 'owner' => $trip->truck->partner?->name ?? 'milik sendiri'],
            'driverId' => $trip->driver_id, 'customerId' => $trip->customer_id, 'routeId' => $trip->route_id,
            'driver' => $trip->driver->name, 'customer' => $trip->customer->name, 'doNumber' => $trip->do_number,
            'route' => "{$trip->route->code} · {$trip->route->origin->name} → {$trip->route->destination->name}", 'km' => $trip->km, 'standard' => $trip->standard_liters,
            'pitKg' => $trip->pit_kg, 'destinationKg' => $trip->destination_kg, 'billedKg' => $trip->billed_kg, 'basis' => Rate::BASES[$trip->weight_basis] ?? $trip->weight_basis,
            'shrink' => $trip->shrinkPct(), 'shrinkTolerance' => $trip->shrink_tolerance_pct, 'shrinkOver' => $trip->isShrinkOver(),
            'rate' => $trip->rate_ton_km, 'income' => $trip->income, 'wage' => $trip->wage, 'advance' => $trip->advance,
            'portLiters' => $trip->port_liters, 'portFuelAmount' => $trip->port_fuel_amount,
            'departed' => ['by' => $trip->departer?->name, 'at' => BusinessTime::iso($trip->created_at), 'files' => $files('berangkat')],
            'arrived' => $trip->arrived_at || $trip->status === 'done'
                ? ['by' => $trip->arriver?->name, 'at' => BusinessTime::iso($trip->arrived_at), 'files' => $files('tiba')] : null,
            'lark' => $trip->source === 'lark', // history settled in Lark: paid there, never slipped or billed here
            'correctable' => $trip->status === 'done' && ! $trip->source && ! $trip->fuel_claim_id && ! $trip->slip_id && ! $trip->invoice_id,
            'claim' => $link($trip->fuelClaim, 'hauling.fuel-claims.show', 'claim'), 'slip' => $link($trip->slip, 'hauling.slips.show', 'slip'), 'invoice' => $link($trip->invoice, 'hauling.invoices.show', 'invoice'),
        ]]);
    }

    public function print(Company $company, Trip $trip)
    {
        $trip->load('truck.partner', 'driver', 'route.origin', 'route.destination', 'customer');

        return Inertia::render('hauling/trips/print', ['trip' => [
            'number' => $trip->number, 'date' => $trip->date->translatedFormat('j F Y'), 'company' => $company->name,
            'driver' => $trip->driver->label, 'truck' => $trip->truck->label, 'plate' => $trip->truck->plate,
            'route' => "{$trip->route->origin->name} → {$trip->route->destination->name}", 'km' => $trip->km,
            'customer' => $trip->customer->name, 'doNumber' => $trip->do_number, 'standardLiters' => $trip->standard_liters,
            'wage' => $trip->wage, 'advance' => $trip->advance, 'pitKg' => $trip->pit_kg, 'destinationKg' => $trip->destination_kg,
        ]]);
    }
}
