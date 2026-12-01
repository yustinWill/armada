<?php

namespace App\Http\Controllers\Shared;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Purchase;
use App\Services\Numbers;
use App\Support\BusinessTime;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** Purchases of parts (workshop) or goods (kantin). Every save replaces the lines and re-posts the stock-in (Purchase::post). */
class PurchaseController extends Controller
{
    public function index(Request $request)
    {
        $payment = array_key_exists((string) $request->query('payment'), Purchase::PAYMENTS) ? $request->query('payment') : null;
        $q = trim((string) $request->query('q'));
        $query = Purchase::with('contact')->withSum('payments as paid', 'amount')->when($payment, fn ($w) => $w->where('payment', $payment))
            // searched here, not by TableQuery, so the total below follows the search
            ->when($q !== '', fn ($w) => $w->where(fn ($w) => $w->where('number', 'like', "%{$q}%")->orWhere('supplier_invoice', 'like', "%{$q}%")
                ->orWhereHas('contact', fn ($c) => $c->where('name', 'like', "%{$q}%")->orWhere('code', 'like', "%{$q}%"))));

        return Inertia::render('shared/purchases/index', [
            'purchases' => TableQuery::paginate($query, $request, [], ['number', 'date', 'total'], 'date')
                ->through(fn (Purchase $p) => [
                    'id' => $p->id, 'number' => $p->number, 'date' => $p->date->translatedFormat('j M Y'), 'supplier' => $p->contact->label,
                    'supplierInvoice' => $p->supplier_invoice, 'payment' => $p->payment, 'dueOn' => $p->due_on?->translatedFormat('j M Y'),
                    'overdue' => $p->total > (float) $p->paid && BusinessTime::overdue($p->due_on), 'total' => $p->total,
                    'lark' => (bool) $p->source, // an opening balance from Lark: no Ubah (edit() refuses it)
                ]),
            'total' => (float) (clone $query)->sum('total'),
            'filters' => ['payment' => $payment, 'q' => $q, 'sort' => $request->query('sort'), 'dir' => $request->query('dir')],
            'payments' => Purchase::PAYMENTS,
        ]);
    }

    public function create()
    {
        return Inertia::render('shared/purchases/form', ['purchase' => null, 'options' => $this->options()]);
    }

    public function edit(Company $company, Purchase $purchase)
    {
        abort_if((bool) $purchase->source, 409, 'Saldo awal dari Lark tidak bisa diubah.');

        return Inertia::render('shared/purchases/form', [
            'purchase' => [
                'id' => $purchase->id, 'number' => $purchase->number, 'date' => $purchase->date->toDateString(), 'contact_id' => $purchase->contact_id,
                'supplier_invoice' => $purchase->supplier_invoice ?? '', 'payment' => $purchase->payment,
                'due_on' => $purchase->due_on?->toDateString() ?? '', 'note' => $purchase->note ?? '',
                'lines' => $purchase->lines()->get()->map(fn ($l) => ['item_id' => $l->item_id, 'qty' => $l->qty, 'pack_size' => $l->pack_size, 'price' => $l->price]),
            ],
            'options' => $this->options(),
        ]);
    }

    /** What the form picks from; a picked item fills its buy price. The supplier quick-add posts to shared.contacts.store. */
    private function options(): array
    {
        return [
            'suppliers' => Contact::role('supplier')->orderBy('code')->get()->map(fn (Contact $c) => $c->option() + ['code' => $c->code]),
            'items' => Item::where('kind', '!=', 'service')->orderBy('name')->get()
                ->map(fn (Item $i) => ['value' => $i->id, 'label' => $i->label, 'price' => $i->buy_price, 'unit' => $i->unit, 'packUnit' => $i->pack_unit, 'packSize' => $i->pack_size]),
            'payments' => Purchase::PAYMENTS,
            'roles' => Contact::ROLES,
        ];
    }

    private function validated(Request $request, Company $company): array
    {
        return $request->validate([
            'date' => ['required', 'date'],
            'contact_id' => ['required', Rule::exists('contacts', 'id')->where('is_supplier', true)],
            'supplier_invoice' => ['nullable', 'string', 'max:50'],
            'payment' => ['required', Rule::in(array_keys(Purchase::PAYMENTS))],
            'due_on' => ['nullable', 'required_if:payment,credit', 'date'],
            'note' => ['nullable', 'string', 'max:255'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.item_id' => ['required', Rule::exists('items', 'id')->where('company_id', $company->id)->where(fn ($q) => $q->where('kind', '!=', 'service'))],
            'lines.*.qty' => ['required', 'numeric', 'min:0.01'],
            'lines.*.pack_size' => ['nullable', 'numeric', 'gt:0'], // 1 or empty = per base unit
            'lines.*.price' => ['required', 'numeric', 'min:0'],
        ], ['due_on.required_if' => 'Isi jatuh tempo untuk pembelian kredit.', 'lines.required' => 'Tambahkan minimal satu barang.'], [
            'date' => 'tanggal', 'contact_id' => 'pemasok', 'supplier_invoice' => 'no. faktur pemasok', 'payment' => 'pembayaran',
            'due_on' => 'jatuh tempo', 'note' => 'catatan', 'lines' => 'barang',
            'lines.*.item_id' => 'barang', 'lines.*.qty' => 'qty', 'lines.*.price' => 'harga beli',
        ]);
    }

    /** Header and lines (replaced as a whole), then the stock-in is re-posted at the purchase prices. */
    private function save(Purchase $purchase, array $data): Purchase
    {
        return DB::transaction(function () use ($purchase, $data) {
            $purchase->fill(Arr::except($data, 'lines'))->fill($data['payment'] === 'cash' ? ['due_on' => null] : [])->save();
            $purchase->lines()->delete();
            foreach ($data['lines'] as $l) {
                $purchase->lines()->create(Arr::only($l, ['item_id', 'qty', 'price']) + ['pack_size' => $l['pack_size'] ?? 1]);
            }
            $purchase->refresh()->post();
            $paid = (float) $purchase->payments()->sum('amount');
            if ($paid > 0 && ($purchase->payment !== 'credit' || $paid > $purchase->total)) {
                throw ValidationException::withMessages(['payment' => 'Pembelian ini sudah dibayar sebagian ke pemasok: harus tetap kredit dengan total minimal sebesar yang sudah dibayar.']);
            }

            return $purchase;
        });
    }

    public function store(Request $request, Company $company)
    {
        $data = $this->validated($request, $company);
        $purchase = DB::transaction(fn () => $this->save(new Purchase(['number' => Numbers::next(Purchase::class, $company->id, 'PB', $data['date'])]), $data));

        return redirect()->route('shared.purchases.show', ['company' => $company->code, 'purchase' => $purchase])
            ->with('success', "Pembelian {$purchase->number} disimpan; stok masuk ".count($data['lines']).' barang.');
    }

    public function update(Request $request, Company $company, Purchase $purchase)
    {
        abort_if((bool) $purchase->source, 409, 'Saldo awal dari Lark tidak bisa diubah.');
        $this->save($purchase, $this->validated($request, $company));

        return redirect()->route('shared.purchases.show', ['company' => $company->code, 'purchase' => $purchase])
            ->with('success', "Pembelian {$purchase->number} disimpan; stok diposting ulang.");
    }

    public function show(Company $company, Purchase $purchase)
    {
        $purchase->load('contact', 'lines.item')->loadSum('payments as paid', 'amount');

        return Inertia::render('shared/purchases/show', ['purchase' => [
            'id' => $purchase->id, 'number' => $purchase->number, 'date' => $purchase->date->translatedFormat('j M Y'),
            'supplier' => $purchase->contact->label, 'supplierCode' => $purchase->contact->code, 'supplierInvoice' => $purchase->supplier_invoice,
            'payment' => Purchase::PAYMENTS[$purchase->payment] ?? $purchase->payment, 'credit' => $purchase->payment === 'credit',
            'dueOn' => $purchase->due_on?->translatedFormat('j M Y'), 'overdue' => $purchase->total > (float) $purchase->paid && BusinessTime::overdue($purchase->due_on),
            'note' => $purchase->note, 'total' => $purchase->total, 'paid' => (float) $purchase->paid, 'lark' => (bool) $purchase->source,
            'lines' => $purchase->lines->map(fn ($l) => [
                'id' => $l->id, 'itemId' => $l->item_id, 'item' => $l->item->label, 'unit' => $l->item->unit, 'qty' => $l->qty, 'price' => $l->price, 'amount' => $l->amount,
                'packSize' => $l->pack_size, 'packUnit' => $l->pack_size != 1 ? ($l->item->pack_unit ?? 'pak') : null,
            ]),
        ]]);
    }
}
