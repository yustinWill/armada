<?php

namespace App\Http\Controllers\Workshop;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Period;
use App\Models\Workshop\Commission;
use App\Models\Workshop\WorkOrder;
use App\Services\Workshop\Commissions;
use App\Support\Scope;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * Commission per period (Commissions::forPeriod): the mechanic share of the service fees each mechanic worked on, minus
 * their open potong rows. Posting freezes it as payable to the mechanic until marked paid.
 */
class CommissionController extends Controller
{
    private function period(Request $request, Company $company): ?Period
    {
        return Period::find($request->input('period')) ?? Commissions::defaultPeriod($company->id);
    }

    public function index(Request $request, Company $company)
    {
        $period = $this->period($request, $company);

        return Inertia::render('workshop/commissions', [
            'period' => $period ? ['id' => (string) $period->id, 'name' => $period->name] : null,
            'rows' => $period ? Commissions::forPeriod($period)->values() : [],
            ...Scope::forPeriod($period),
            'mechanicShare' => WorkOrder::MECHANIC_SHARE,
        ]);
    }

    public function post(Request $request, Company $company)
    {
        $period = $this->period($request, $company) ?? abort(404);
        $kantin = $request->validate(['kantin' => ['array'], 'kantin.*' => ['integer']])['kantin'] ?? [];
        $n = Commissions::post($period, array_map('intval', $kantin));

        return back()->with('success', $n ? "{$n} slip komisi {$period->name} diposting." : 'Tidak ada komisi baru untuk diposting.');
    }

    public function pay(Company $company, Commission $commission)
    {
        abort_if((bool) $commission->paid_at, 409, 'Komisi ini sudah dibayar.');
        $commission->load('contact')->update(['paid_at' => now()]);

        return back()->with('success', "Komisi {$commission->contact->name} ditandai dibayar.");
    }

    /** Undo of a mistaken "Tandai dibayar": paid_at is only the record of the payout, nothing else reads it. */
    public function unpay(Company $company, Commission $commission)
    {
        abort_unless((bool) $commission->paid_at, 409, 'Komisi ini belum ditandai dibayar.');
        $commission->load('contact')->update(['paid_at' => null]);

        return back()->with('success', "Tanda dibayar komisi {$commission->contact->name} dibatalkan.");
    }
}
