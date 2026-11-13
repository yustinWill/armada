<?php

namespace App\Http\Controllers\Shared;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Workshop\ReceivableController;
use App\Models\Company;
use App\Models\Purchase;
use App\Models\PurchasePayment;
use App\Support\BusinessTime;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** Hutang (user, 2026-11-04): credit purchases of the workshop or kantin with their instalments and age per supplier; the mirror of Piutang. */
class PayableController extends Controller
{
    public function index(Request $request)
    {
        $tab = in_array($request->query('tab'), ['open', 'paid', 'all'], true) ? $request->query('tab') : 'open';
        $q = trim((string) $request->query('q'));
        $today = BusinessTime::today();
        $late = fn (Purchase $p) => (int) ($p->due_on ?? $p->date)->diffInDays($today, false);

        $aging = [];
        foreach (Purchase::unpaid()->get() as $p) {
            $aging[$p->contact_id] ??= ['contact' => $p->contact->label, 'total' => 0] + array_fill_keys(array_keys(ReceivableController::BUCKETS), 0);
            $aging[$p->contact_id][ReceivableController::bucket($late($p))] += $p->total - $p->paid;
            $aging[$p->contact_id]['total'] += $p->total - $p->paid;
        }

        $purchases = Purchase::credit()->with('payments')->orderBy('date')
            ->when($q !== '', fn ($w) => $w->where(fn ($w) => $w->where('number', 'like', "%{$q}%")->orWhere('supplier_invoice', 'like', "%{$q}%")
                ->orWhereHas('contact', fn ($c) => $c->where('name', 'like', "%{$q}%")->orWhere('code', 'like', "%{$q}%"))))
            ->get()
            ->filter(fn (Purchase $p) => match ($tab) {
                'open' => $p->total > $p->paid, 'paid' => $p->total <= $p->paid, default => true
            })
            ->map(function (Purchase $p) use ($late) {
                $days = $late($p);

                return [
                    'id' => $p->id, 'number' => $p->number, 'supplierInvoice' => $p->supplier_invoice, 'contactKey' => $p->contact_id, 'supplier' => $p->contact->label,
                    'date' => $p->date->translatedFormat('j M Y'), 'dueOn' => ($p->due_on ?? $p->date)->translatedFormat('j M Y'),
                    'total' => $p->total, 'paid' => (float) $p->paid, 'left' => $p->total - $p->paid,
                    'age' => $p->total <= $p->paid ? 'Lunas' : ($days > 0 ? "lewat {$days} hari" : ($days === 0 ? 'jatuh tempo hari ini' : (-$days).' hari lagi')),
                    'late' => $p->total > $p->paid && $days > 0,
                    'payments' => $p->payments->sortBy('date')->map(fn ($r) => ['id' => $r->id, 'date' => $r->date->translatedFormat('j M Y'), 'amount' => $r->amount, 'note' => $r->note])->values(),
                ];
            });

        return Inertia::render('shared/payables', [
            'aging' => collect($aging)->sortByDesc('total')->values(),
            'buckets' => ReceivableController::BUCKETS,
            'groups' => $purchases->groupBy('contactKey')->map(fn ($rows) => [
                'key' => $rows->first()['contactKey'], 'supplier' => $rows->first()['supplier'], 'rows' => $rows->values(),
                'total' => $rows->sum('total'), 'paid' => $rows->sum('paid'), 'left' => $rows->sum('left'),
            ])->sortByDesc('left')->values(),
            'filters' => ['tab' => $tab, 'q' => $q],
        ]);
    }

    public function pay(Request $request, Company $company, Purchase $purchase)
    {
        $left = $purchase->total - $purchase->payments()->sum('amount');
        abort_unless($purchase->payment === 'credit' && $left > 0, 409, 'Pembelian ini tidak punya sisa hutang.');
        $purchase->payments()->create($request->validate([
            'date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'min:1', "max:{$left}"],
            'note' => ['nullable', 'string', 'max:255'],
        ], [], ['date' => 'tanggal', 'amount' => 'jumlah', 'note' => 'catatan']));

        return back()->with('success', "Pembayaran {$purchase->number} tercatat.");
    }

    /** A payment typed wrong: removed, so the purchase is owed again. */
    public function destroyPayment(Company $company, Purchase $purchase, PurchasePayment $payment)
    {
        abort_unless($payment->purchase_id === $purchase->id, 404);
        $payment->delete();

        return back()->with('success', "Pembayaran {$purchase->number} dihapus.");
    }
}
