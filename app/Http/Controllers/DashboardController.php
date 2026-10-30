<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Services\Hauling\Periods;
use App\Services\Hauling\TruckProfit;
use App\Services\Hauling\TruckStatus;
use Carbon\CarbonPeriod;
use Inertia\Inertia;

/** Dasbor of the company in the URL: the workshop and kantin ones live in their areas' controllers. */
class DashboardController extends Controller
{
    public function __invoke(Company $company)
    {
        if ($company->code === Company::WORKSHOP) {
            return app(Workshop\DashboardController::class)($company);
        }
        if ($company->code === Company::KANTIN) {
            return app(Kantin\DashboardController::class)(request(), $company);
        }
        abort_unless($company->code === Company::HAULING, 404);

        $period = Periods::current();
        $rows = $period ? TruckProfit::forPeriod($period) : collect();
        $daily = $period ? Trip::where('status', 'done')->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])
            ->groupBy('date')->selectRaw('date, SUM(billed_kg) / 1000 t, COUNT(*) n, SUM(income) income')->get()->keyBy(fn ($r) => $r->date->toDateString()) : collect();
        $tolerance = Setting::for($company->id)->fuel_tolerance_pct;

        return Inertia::render('hauling/dashboard', [
            'period' => $period ? "{$period->name} · {$period->starts_on->translatedFormat('j M')}–{$period->ends_on->translatedFormat('j M Y')}" : null,
            'kpis' => [
                'trips' => $rows->sum('trips'), 'tonnes' => round($rows->sum('tonnes')), 'trucks' => $rows->count(),
                'income' => round($rows->sum('income')), 'profit' => round($rows->sum('profit')), 'lossTrucks' => $rows->where('profit', '<', 0)->count(),
                'fuelVariance' => $rows->sum('standard_liters') ? ($rows->sum('fuel_liters') - $rows->sum('standard_liters')) / $rows->sum('standard_liters') : 0,
                'fuelLiters' => round($rows->sum('fuel_liters')),
                'openTrips' => Trip::where('status', 'open')->count(),
                'pendingClaims' => FuelClaim::where('status', 'pending')->count(),
                'receivable' => round(Invoice::withSum('payments', 'amount')->get()->sum(fn (Invoice $i) => max(0, $i->amount - $i->payments_sum_amount))),
            ],
            'daily' => $period ? collect(CarbonPeriod::create($period->starts_on, $period->ends_on))
                ->map(fn ($d) => ['day' => (int) $d->format('j'), 't' => round($daily[$d->toDateString()]->t ?? 0, 1),
                    'trips' => (int) ($daily[$d->toDateString()]->n ?? 0), 'income' => round($daily[$d->toDateString()]->income ?? 0)])->values() : [],
            'pendingClaims' => FuelClaim::with('truck', 'driver')->withCount('trips')->where('status', 'pending')
                ->orderByRaw('(port_liters + wsta_liters) / NULLIF(standard_liters, 0) DESC')->limit(6)->get()
                ->map(fn (FuelClaim $c) => [
                    'id' => $c->id, 'date' => $c->date->translatedFormat('j M'), 'truck' => $c->truck->code, 'driver' => $c->driver->name,
                    'variance' => $c->variance(), 'over' => $c->isOver($tolerance), 'amount' => $c->amount,
                    'liters' => $c->liters(), 'standard' => $c->standard_liters, 'trips' => $c->trips_count,
                ]),
            'claimsUrl' => route('hauling.fuel-claims.index'),
            'trucks' => TruckStatus::all($rows),
            'tolerance' => $tolerance,
        ]);
    }
}
