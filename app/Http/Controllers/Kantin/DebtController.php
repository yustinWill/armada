<?php

namespace App\Http\Controllers\Kantin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Kantin\Sale;
use App\Services\Kantin\Report;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

/**
 * Siapa Berutang: open kantin kredit per person. It is paid here in cash, or deducted by a driver slip, partner
 * settlement or mechanic commission whose maker ticks the person (Kantin\Debts).
 */
class DebtController extends Controller
{
    public function index(Request $request, Company $company)
    {
        $all = Report::owing($company->id)->get();

        return Inertia::render('kantin/debts/index', [
            'rows' => TableQuery::paginate(Report::owing($company->id), $request, ['code', 'name'], ['credit', 'name'], 'credit')
                ->through(fn (Contact $c) => [
                    'id' => $c->id, 'label' => $c->label, 'credit' => (float) $c->credit,
                    'kind' => $c->is_driver ? 'Sopir' : ($c->is_mechanic ? 'Mekanik' : ($c->is_partner ? 'Mitra' : 'Karyawan')),
                ]),
            'totals' => ['people' => $all->count(), 'credit' => (float) $all->sum('credit')],
            'filters' => $request->only('q', 'sort', 'dir'),
            // the person's open notes, asked for when their row is opened
            'notes' => Inertia::optional(fn () => [
                'contact' => (int) $request->query('contact'),
                'sales' => Sale::where('contact_id', (int) $request->query('contact'))->openCredit()->with('contact', 'lines.item', 'deduction')
                    ->orderBy('date')->orderBy('number')->get()->map(fn (Sale $s) => SaleController::row($s)),
            ]),
        ]);
    }

    /** The person pays all their open kantin credit in cash. */
    public function pay(Company $company, Contact $contact)
    {
        $sales = Sale::where('contact_id', $contact->id)->openCredit()->get();
        $amount = (float) $sales->sum('total');
        abort_unless($amount > 0, 409, 'Tidak ada kredit yang belum dibayar.');
        // one save per sale, not one query: a query fires no model event, so Riwayat Perubahan wouldn't show who took the cash
        DB::transaction(fn () => $sales->each->update(['paid_at' => now()]));

        return back()->with('success', "Pelunasan {$contact->label} Rp ".number_format($amount, 0, ',', '.').' tersimpan.');
    }
}
