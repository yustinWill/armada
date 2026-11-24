<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\InvoicePayment;
use App\Support\BusinessTime;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Tagihan Pelanggan: one invoice per customer per period; paid in instalments or offset against what we owe them. */
class InvoiceController extends Controller
{
    use PeriodDocuments;

    public function index(Request $request, Company $company)
    {
        $open = $request->query('status', 'open') === 'open';
        $query = Invoice::with('customer', 'period')->withSum('payments', 'amount')
            ->when($open, fn ($q) => $q->whereRaw('amount > (SELECT COALESCE(SUM(amount), 0) FROM hauling_invoice_payments p WHERE p.invoice_id = hauling_invoices.id)'));
        $all = Invoice::withSum('payments', 'amount')->get();

        return Inertia::render('hauling/invoices/index', [
            'invoices' => TableQuery::paginate($query, $request, ['number', 'customer.name'], ['date', 'due_on', 'amount'], 'date')
                ->through(fn (Invoice $i) => $this->row($i)),
            'totals' => [
                'receivable' => $all->sum(fn (Invoice $i) => max(0, $i->balance())),
                'overdue' => $all->filter(fn (Invoice $i) => $i->balance() > 0 && $i->due_on->lte(BusinessTime::today()))->sum(fn (Invoice $i) => $i->balance()),
            ],
            'filters' => $request->only('q', 'sort', 'dir') + ['status' => $open ? 'open' : 'all'],
            'periods' => $this->periodOptions(),
        ]);
    }

    private function row(Invoice $i): array
    {
        return [
            'id' => $i->id, 'number' => $i->number, 'date' => $i->date->translatedFormat('j M Y'), 'customer' => $i->customer->name,
            'period' => $i->period?->name, 'amount' => $i->amount, 'paid' => $i->paid(), 'balance' => $i->balance(),
            'due' => $i->due_on->translatedFormat('j M Y'), 'overdue' => $i->balance() > 0 && $i->due_on->lte(BusinessTime::today()), 'status' => $i->status(),
        ];
    }

    public function generate(Request $request, Company $company)
    {
        return $this->generateFor($request, 'tagihan', fn ($period) => Invoice::generate($period));
    }

    public function show(Company $company, Invoice $invoice)
    {
        $invoice->load('customer', 'period', 'payments', 'trips.route')->loadSum('payments', 'amount');

        return Inertia::render('hauling/invoices/show', [
            'invoice' => $this->row($invoice) + ['customerId' => $invoice->customer_id, 'customerLabel' => $invoice->customer->label],
            'byRoute' => $invoice->trips->groupBy('route.code')->map(fn ($trips, $route) => [
                'route' => $route, 'routeId' => $trips->first()->route_id, 'km' => $trips->first()->km, 'trips' => $trips->count(), 'tonnes' => $trips->sum('billed_kg') / 1000,
                'rate' => $trips->first()->rate_ton_km, 'amount' => $trips->sum('income'),
            ])->values(),
            'payments' => $invoice->payments->sortBy('date')->values()->map(fn (InvoicePayment $p) => [
                'id' => $p->id, 'date' => $p->date->translatedFormat('j M Y'), 'method' => InvoicePayment::METHODS[$p->method], 'amount' => $p->amount, 'note' => $p->note,
            ]),
            'methods' => collect(InvoicePayment::METHODS)->map(fn ($label, $value) => compact('value', 'label'))->values(),
        ]);
    }

    public function pay(Request $request, Company $company, Invoice $invoice)
    {
        $data = $request->validate([
            'date' => ['required', 'date'],
            'method' => ['required', Rule::in(array_keys(InvoicePayment::METHODS))],
            'amount' => ['required', 'numeric', 'min:1', 'max:'.$invoice->balance()],
            'note' => ['nullable', 'string', 'max:255'],
        ], ['amount.max' => 'Melebihi sisa tagihan.'], ['date' => 'tanggal', 'method' => 'cara', 'amount' => 'jumlah']);
        $invoice->payments()->create($data);

        return back()->with('success', 'Pembayaran dicatat.');
    }

    public function destroyPayment(Company $company, Invoice $invoice, InvoicePayment $payment)
    {
        abort_unless($payment->invoice_id === $invoice->id, 404);
        $payment->delete();

        return back()->with('success', 'Pembayaran dihapus.');
    }
}
