<?php

namespace App\Http\Controllers\Kantin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Kantin\Sale;
use App\Services\Kantin\Report;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Siapa Berutang: open kantin credit (paid here in cash) and potong (netted by the person's next slip), per person. */
class DebtController extends Controller
{
    public function index(Request $request, Company $company)
    {
        $tab = in_array($request->query('tab'), ['all', 'credit', 'potong'], true) ? $request->query('tab') : 'all';
        $all = Report::owing($company->id)->get();
        $query = Report::owing($company->id)
            ->when($tab !== 'all', fn ($q) => $q->whereRaw(($tab === 'credit' ? Report::CREDIT : Report::POTONG).' > 0', [$company->id]));

        return Inertia::render('kantin/debts/index', [
            'rows' => TableQuery::paginate($query, $request, ['code', 'name'], ['owed', 'credit', 'potong', 'name'], 'owed')
                ->through(fn (Contact $c) => [
                    'id' => $c->id, 'label' => $c->label, 'kind' => $c->is_driver ? 'Sopir' : ($c->is_mechanic ? 'Mekanik' : 'Karyawan'),
                    'credit' => (float) $c->credit, 'potong' => (float) $c->potong, 'owed' => (float) $c->owed,
                ]),
            'totals' => ['people' => $all->count(), 'owed' => (float) $all->sum('owed'), 'credit' => (float) $all->sum('credit'), 'potong' => (float) $all->sum('potong')],
            'filters' => $request->only('q', 'sort', 'dir') + ['tab' => $tab],
            // the person's open notes, asked for when their row is opened
            'notes' => Inertia::optional(fn () => $this->notes($company, (int) $request->query('contact'))),
        ]);
    }

    private function notes(Company $company, int $contactId): array
    {
        $potongSales = Deduction::where('source', 'kantin_sale')->open()->select('source_id');

        return [
            'contact' => $contactId,
            'sales' => Sale::where('contact_id', $contactId)->where(fn ($q) => $q->openCredit()->orWhereIn('id', $potongSales))
                ->with('contact', 'lines.item', 'deduction')->orderBy('date')->orderBy('number')->get()->map(fn (Sale $s) => SaleController::row($s)),
            'other' => Deduction::where('contact_id', $contactId)->open()->where('source', '!=', 'kantin_sale')->orderBy('date')->get()
                ->map(fn (Deduction $d) => ['id' => $d->id, 'dateLabel' => $d->date->translatedFormat('j M Y'), 'note' => $d->note ?? $d->source, 'amount' => $d->amount]),
        ];
    }

    /** A Kepala moves the chosen unpaid credit notes of the person to potong gaji (netted on their next slip). */
    public function potong(Request $request, Company $company, Contact $contact)
    {
        $open = Sale::where('contact_id', $contact->id)->openCredit();
        $data = $request->validate([
            'sales' => ['required', 'array', 'min:1'],
            'sales.*' => ['distinct', Rule::in($open->clone()->pluck('id'))],
        ], ['sales.required' => 'Pilih nota kredit yang dipotong gaji.', 'sales.*.in' => 'Nota itu bukan kredit yang belum dibayar.'], ['sales' => 'nota']);

        $total = DB::transaction(function () use ($open, $data, $request) {
            $sales = $open->whereKey($data['sales'])->get();
            $sales->each->toPotong($request->user()->id);

            return $sales->sum('total');
        });

        return back()->with('success', count($data['sales'])." nota {$contact->label} Rp ".number_format($total, 0, ',', '.').' dipindah ke potong gaji.');
    }

    /** The person pays all their open kantin credit in cash. */
    public function pay(Company $company, Contact $contact)
    {
        $sales = Sale::where('contact_id', $contact->id)->openCredit();
        $amount = (float) $sales->clone()->sum('total');
        abort_unless($amount > 0, 409, 'Tidak ada kredit yang belum dibayar.');
        $sales->update(['paid_at' => now()]);

        return back()->with('success', "Pelunasan {$contact->label} Rp ".number_format($amount, 0, ',', '.').' tersimpan.');
    }
}
