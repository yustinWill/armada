<?php

namespace App\Http\Controllers\Kantin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Kantin\Sale;
use App\Models\Shared\Employee;
use App\Services\Kantin\Report;
use App\Support\BusinessTime;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

/**
 * Siapa Berutang: open kantin kredit per person. It is paid here in cash, or deducted by a driver slip, partner
 * settlement, mechanic commission or staff payroll whose maker ticks the person (Kantin\Debts).
 */
class DebtController extends Controller
{
    public function index(Request $request, Company $company)
    {
        $all = Report::owing($company->id)->get();
        $staff = Employee::withoutGlobalScopes()->pluck('contact_id')->flip(); // on some company's Gaji Karyawan

        return Inertia::render('kantin/debts/index', [
            'rows' => TableQuery::paginate(Report::owing($company->id), $request, ['code', 'name'], ['credit', 'name'], 'credit')
                ->through(fn (Contact $c) => [
                    'id' => $c->id, 'label' => $c->label, 'code' => $c->code, 'credit' => (float) $c->credit,
                    'kind' => $c->is_driver ? 'Sopir' : ($c->is_mechanic ? 'Mekanik' : ($c->is_partner ? 'Mitra' : 'Karyawan')),
                    // every pay run that offers this person's kantin kredit (Kantin\Debts::people): none = paid in cash only
                    'payrun' => collect(['Slip sopir' => $c->is_driver, 'Komisi mekanik' => $c->is_mechanic, 'Settlement mitra' => $c->is_partner, 'Gaji karyawan' => $staff->has($c->id)])
                        ->filter()->keys()->join(', ') ?: null,
                ]),
            'totals' => ['people' => $all->count(), 'credit' => (float) $all->sum('credit')],
            'filters' => $request->only('q', 'sort', 'dir'),
            // cash pelunasan of the last 30 days, one row per click of Terima pelunasan, so a wrong one can be undone
            'settled' => self::settled()->where('paid_at', '>=', now()->subDays(30))
                ->selectRaw('contact_id, paid_at, COUNT(*) notes, SUM(total) amount')->groupBy('contact_id', 'paid_at')
                ->orderByDesc('paid_at')->limit(20)->with('contact')->get()
                ->map(fn (Sale $s) => [
                    'contactId' => $s->contact_id, 'label' => $s->contact->label, 'paidAt' => $s->paid_at->toDateTimeString(),
                    'when' => BusinessTime::day($s->paid_at, 'j M Y H:i'), 'notes' => (int) $s->notes, 'amount' => (float) $s->amount,
                ]),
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

    /** Kredit paid in cash here: not deducted by a pay run (Kantin\Debts sets paid_at too, and its own batal-bayar undoes that). */
    private static function settled()
    {
        return Sale::where('payment', 'credit')->whereNotNull('paid_at')->doesntHave('deduction');
    }

    /** Undo one pelunasan (the notes paid together at `paid_at`): they are owed again. */
    public function unpay(Request $request, Company $company, Contact $contact)
    {
        $paidAt = $request->validate(['paid_at' => ['required', 'date']])['paid_at'];
        $sales = self::settled()->where('contact_id', $contact->id)->where('paid_at', $paidAt)->get();
        abort_if($sales->isEmpty(), 409, 'Pelunasan ini tidak ditemukan.');
        DB::transaction(fn () => $sales->each->update(['paid_at' => null]));

        return back()->with('success', "Pelunasan {$contact->label} Rp ".number_format($sales->sum('total'), 0, ',', '.').' dibatalkan.');
    }
}
