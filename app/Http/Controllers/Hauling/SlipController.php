<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Slip;
use App\Models\Hauling\Trip;
use App\Models\Period;
use App\Support\BusinessTime;
use App\Support\Scope;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** Slip Sopir: wages of the period's trips − advances − every open potong of the driver (any company). */
class SlipController extends Controller
{
    use PeriodDocuments;

    public function index(Request $request, Company $company)
    {
        [, $period, $from, $to] = Scope::read($request); // slips are made per period: one period at a time
        $periodId = $period?->id;
        $query = Slip::with('driver', 'period')->when($periodId, fn ($q) => $q->where('period_id', $periodId));
        $totals = (clone $query)->selectRaw('SUM(wages) wages, SUM(advances) advances, SUM(deductions) deductions, SUM(net) net')->first();

        return Inertia::render('hauling/slips/index', [
            'slips' => TableQuery::paginate($query, $request, ['number', 'driver.name'], ['net', 'trip_count', 'wages'], 'net')
                ->through(fn (Slip $s) => [
                    'id' => $s->id, 'number' => $s->number, 'period' => $s->period->name, 'driver' => $s->driver->label,
                    'trips' => $s->trip_count, 'wages' => $s->wages, 'advances' => $s->advances, 'deductions' => $s->deductions,
                    'net' => $s->net, 'paid' => BusinessTime::day($s->paid_at),
                ]),
            'totals' => $totals,
            'filters' => $request->only('q', 'sort', 'dir') + ['period' => (string) $periodId],
            'periods' => $this->periodOptions(),
            'waiting' => $this->waitingClaims(),
            'scope' => Scope::prop('period', $period, $from, $to), 'choices' => Scope::periods(),
            'kantin' => $this->kantinPeople($request, fn (Period $p) => Trip::where('status', 'done')->whereNull('slip_id')->whereNull('source')
                ->whereBetween('date', [$p->starts_on->toDateString(), $p->ends_on->toDateString()])
                ->whereNotIn('driver_id', Slip::where('period_id', $p->id)->select('driver_id'))->distinct()->pluck('driver_id')),
        ]);
    }

    /** Fuel claims still undecided, per period id: the slip dialog warns that an excess cut later lands on the next slip. */
    private function waitingClaims(): array
    {
        $dates = FuelClaim::where('status', 'pending')->pluck('date');

        return Period::all()->mapWithKeys(fn (Period $p) => [$p->id => $dates->filter(fn ($d) => $d->between($p->starts_on, $p->ends_on))->count()])
            ->filter()->all();
    }

    public function generate(Request $request, Company $company)
    {
        return $this->generateFor($request, 'slip', fn ($period, $kantin) => Slip::generate($period, $kantin));
    }

    public function show(Company $company, Slip $slip)
    {
        $slip->load('driver', 'period', 'trips.truck', 'trips.route');

        return Inertia::render('hauling/slips/show', ['slip' => [
            'id' => $slip->id, 'number' => $slip->number, 'driver' => $slip->driver->label, 'driverId' => $slip->driver_id, 'period' => $slip->period->name,
            'wages' => $slip->wages, 'advances' => $slip->advances, 'deductions' => $slip->deductions, 'net' => $slip->net,
            'paid' => BusinessTime::day($slip->paid_at),
            'trips' => $slip->trips->sortBy('date')->values()->map(fn ($t) => [
                'id' => $t->id, 'number' => $t->number, 'date' => $t->date->translatedFormat('j M'), 'truck' => $t->truck->code, 'truckId' => $t->truck_id,
                'route' => $t->route->code, 'routeId' => $t->route_id, 'wage' => $t->wage, 'advance' => $t->advance,
            ]),
            'deductionRows' => $slip->settledDeductions->map(fn ($d) => [
                'id' => $d->id, 'date' => $d->date->translatedFormat('j M'), 'company' => $d->company->short, 'note' => $d->note, 'amount' => $d->amount,
            ]),
        ]]);
    }

    public function pay(Company $company, Slip $slip)
    {
        abort_if($slip->paid_at || $slip->net <= 0, 409);
        $slip->update(['paid_at' => now()]);

        return back()->with('success', "Slip {$slip->number} ditandai dibayar.");
    }

    /** Undo of a mistaken "Tandai dibayar": paid_at is only the record of the payout, nothing else reads it. */
    public function unpay(Company $company, Slip $slip)
    {
        abort_unless((bool) $slip->paid_at, 409, 'Slip ini belum ditandai dibayar.');
        $slip->update(['paid_at' => null]);

        return back()->with('success', "Tanda dibayar slip {$slip->number} dibatalkan.");
    }
}
