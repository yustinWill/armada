<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Hauling\Settlement;
use App\Models\Period;
use App\Services\Hauling\TruckProfit;
use App\Support\BusinessTime;
use App\Support\Scope;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** Settlement Mitra: a partner's trucks' profit + last period's loss − DP instalment − their potong. */
class SettlementController extends Controller
{
    use PeriodDocuments;

    public function index(Request $request, Company $company)
    {
        [$view, $period, $from, $to] = Scope::read($request, 'all'); // per period, or every period
        $query = Settlement::with('partner', 'period')->when($view === 'period' && $period, fn ($q) => $q->where('period_id', $period->id));

        return Inertia::render('hauling/settlements/index', [
            'settlements' => TableQuery::paginate($query, $request, ['number', 'partner.name'], ['net', 'id'], 'id')
                ->through(fn (Settlement $s) => [
                    'id' => $s->id, 'number' => $s->number, 'period' => $s->period->name, 'partner' => $s->partner->name,
                    'trucks' => collect($s->lines)->pluck('truck')->implode(', '), 'profit' => $s->profit, 'carried' => $s->carried_loss,
                    'dp' => $s->dp, 'deductions' => $s->deductions, 'net' => $s->net, 'paid' => BusinessTime::day($s->paid_at),
                ]),
            'filters' => $request->only('q', 'sort', 'dir', 'view', 'period'),
            'periods' => $this->periodOptions(),
            'scope' => Scope::prop($view === 'range' ? 'all' : $view, $period, $view === 'all' ? null : $from, $to), 'choices' => Scope::periods(),
            'kantin' => $this->kantinPeople($request, fn (Period $p) => TruckProfit::forPeriod($p, carry: false)->reject(fn ($r) => $r['own'])
                ->pluck('partner_id')->unique()->diff(Settlement::where('period_id', $p->id)->pluck('partner_id'))),
        ]);
    }

    public function generate(Request $request, Company $company)
    {
        return $this->generateFor($request, 'settlement', fn ($period, $kantin) => Settlement::generate($period, $kantin));
    }

    public function show(Company $company, Settlement $settlement)
    {
        $settlement->load('partner', 'period');

        return Inertia::render('hauling/settlements/show', ['settlement' => [
            'id' => $settlement->id, 'number' => $settlement->number, 'partner' => $settlement->partner->label, 'partnerCode' => $settlement->partner->code, 'period' => $settlement->period->name,
            'profit' => $settlement->profit, 'carried' => $settlement->carried_loss, 'dp' => $settlement->dp, 'deductions' => $settlement->deductions,
            'net' => $settlement->net, 'paid' => BusinessTime::day($settlement->paid_at), 'lines' => $settlement->lines, 'gaps' => $settlement->gaps(),
        ]]);
    }

    public function pay(Company $company, Settlement $settlement)
    {
        abort_if($settlement->paid_at || $settlement->net <= 0, 409);
        $settlement->update(['paid_at' => now()]);

        return back()->with('success', "Settlement {$settlement->number} ditandai dibayar.");
    }

    /** Undo of a mistaken "Tandai dibayar": paid_at is only the record of the payout, nothing else reads it. */
    public function unpay(Company $company, Settlement $settlement)
    {
        abort_unless((bool) $settlement->paid_at, 409, 'Settlement ini belum ditandai dibayar.');
        $settlement->update(['paid_at' => null]);

        return back()->with('success', "Tanda dibayar settlement {$settlement->number} dibatalkan.");
    }
}
