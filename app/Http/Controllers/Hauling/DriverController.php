<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Slip;
use App\Models\Hauling\Trip;
use App\Services\Kantin\Report;
use App\Support\Scope;
use Carbon\CarbonPeriod;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * A driver (user, 2026-11-13: Produktivitas Sopir needs the calculation behind each number): the period's trips, the
 * days worked, fuel claims and slips, and what the driver still owes.
 */
class DriverController extends Controller
{
    public function show(Request $request, Company $company, Contact $contact)
    {
        [$view, $period, $from, $to] = Scope::read($request, 'month', first: fn () => Trip::where('driver_id', $contact->id)->where('status', 'done')->min('date'));
        $in = fn ($q) => $from ? $q->whereBetween('date', [$from, $to]) : $q->whereRaw('1 = 0');
        $trips = $in(Trip::with('truck', 'route')->where('driver_id', $contact->id)->where('status', '!=', 'cancelled'))->orderBy('date')->orderBy('number')->get();
        $done = $trips->where('status', 'done');
        $claims = $in(FuelClaim::with('truck')->withCount('trips')->where('driver_id', $contact->id))->orderBy('date')->get();
        $setting = Setting::for($company->id);
        $kantin = Company::where('code', Company::KANTIN)->first();

        return Inertia::render('hauling/drivers/show', [
            'driver' => $contact->only('id', 'code', 'name', 'phone', 'active') + ['label' => $contact->label],
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            // the calendar of the scope: each day with the driver's finished trips (Okupansi = days with one ÷ days)
            'days' => $from ? collect(CarbonPeriod::create($from, $to))->map(fn ($d) => ['date' => $d->toDateString(), 'label' => $d->translatedFormat('D j M'), 'trips' => $done->filter(fn ($t) => $t->date->isSameDay($d))->count()])->values() : [],
            'trips' => $trips->map(fn (Trip $t) => [
                'id' => $t->id, 'number' => $t->number, 'day' => $t->date->toDateString(), 'date' => $t->date->translatedFormat('j M Y'), 'truckId' => $t->truck_id, 'truck' => $t->truck->code,
                'routeId' => $t->route_id, 'route' => $t->route?->code, 'status' => $t->status, 'tonnes' => round(($t->billed_kg ?? 0) / 1000, 2),
                'income' => $t->income, 'wage' => $t->wage, 'advance' => $t->advance, 'claimed' => (bool) $t->fuel_claim_id,
            ])->values(),
            'claims' => $claims->map(fn (FuelClaim $c) => [
                'id' => $c->id, 'number' => $c->number, 'day' => $c->date->toDateString(), 'date' => $c->date->translatedFormat('j M Y'), 'truck' => $c->truck->code, 'truckId' => $c->truck_id, 'trips' => $c->trips_count,
                'liters' => $c->liters(), 'standard' => $c->standard_liters, 'variance' => $c->variance(), 'over' => $c->isOver($setting), 'amount' => $c->amount, 'status' => $c->status,
            ])->values(),
            'slips' => Slip::with('period')->where('driver_id', $contact->id)->orderByDesc('id')
                ->when($from, fn ($q) => $q->whereHas('period', fn ($p) => $p->where('starts_on', '<=', $to)->where('ends_on', '>=', $from)))->limit(12)->get()->map(fn (Slip $s) => [
                'id' => $s->id, 'number' => $s->number, 'period' => $s->period?->name, 'wages' => $s->wages, 'advances' => $s->advances,
                'deductions' => $s->deductions, 'net' => $s->net, 'paid' => (bool) $s->paid_at,
            ])->values(),
            'owes' => [
                'potong' => (float) Deduction::withoutGlobalScopes()->open()->where('contact_id', $contact->id)->sum('amount'),
                'kantin' => $kantin ? (float) (Report::owing($kantin->id)->where('contacts.id', $contact->id)->first()?->credit ?? 0) : 0.0,
            ],
            'tolerance' => $setting->fuelToleranceLabel(),
        ]);
    }
}
