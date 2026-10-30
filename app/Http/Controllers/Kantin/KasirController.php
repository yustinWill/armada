<?php

namespace App\Http\Controllers\Kantin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Kantin\Sale;
use App\Services\Kantin\Report;
use App\Support\Access;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/**
 * The cashier: search goods by keyboard, pick the buyer (or none: umum, cash only), cash / credit / potong, F9.
 * The cart lives in the browser; saving rings it up at the goods' sell prices (Sale::ring: stock out at
 * moving-average HPP, potong writes a Deduction).
 */
class KasirController extends Controller
{
    public function index(Request $request, Company $company)
    {
        $date = $request->date('date')?->min(now())->toDateString() ?? now()->toDateString();
        $owing = Report::owing($company->id)->get()->keyBy('id');

        return Inertia::render('kantin/kasir', [
            'date' => $date,
            // best sellers first, so the goods rung most often are at the top before anything is typed
            'items' => Item::where('kind', '!=', 'service')->withSum('movements as on_hand', 'qty')
                ->addSelect(['sold' => DB::table('kantin_sale_lines')->selectRaw('COALESCE(SUM(qty), 0)')->whereColumn('item_id', 'items.id')])
                ->orderByDesc('sold')->orderBy('name')->get()
                ->map(fn (Item $i) => ['id' => $i->id, 'code' => $i->code, 'name' => $i->name, 'price' => $i->sell_price, 'buy' => $i->buy_price, 'onHand' => (float) $i->on_hand]),
            'buyers' => self::buyers()->orderBy('code')->get()->map(fn (Contact $c) => [
                'value' => $c->id, 'label' => $c->label, 'code' => $c->code,
                'credit' => (float) ($owing[$c->id]->credit ?? 0), 'potong' => (float) ($owing[$c->id]->potong ?? 0),
            ]),
            'payments' => self::payments($request, $company),
            'sales' => Sale::with('contact', 'lines.item', 'deduction')->where('date', $date)->orderByDesc('number')->get()
                ->map(fn (Sale $s) => SaleController::row($s)),
        ]);
    }

    /** A Kasir rings cash or credit; potong gaji needs a Kepala (user, 2026-10-30), who can turn credit into potong later. */
    private static function payments(Request $request, Company $company): array
    {
        return Access::allows($request->user(), $company, 'approve') ? Sale::PAYMENTS : Arr::except(Sale::PAYMENTS, 'potong');
    }

    /** Who may buy on credit or potong: staff, drivers and mechanics. */
    private static function buyers()
    {
        return Contact::where(fn ($q) => $q->role('staff')->orWhere('is_driver', true)->orWhere('is_mechanic', true));
    }

    public function store(Request $request, Company $company)
    {
        $data = $request->validate([
            'date' => ['required', 'date', 'before_or_equal:today'],
            'contact_id' => ['nullable', 'required_unless:payment,cash', Rule::in(self::buyers()->pluck('id'))],
            'payment' => ['required', Rule::in(array_keys(self::payments($request, $company)))],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.item_id' => ['required', 'distinct', Rule::exists('items', 'id')->where('company_id', $company->id)->whereNot('kind', 'service')],
            'lines.*.qty' => ['required', 'numeric', 'gt:0'],
        ], ['contact_id.required_unless' => 'Kredit dan potong gaji perlu pembeli.', 'lines.required' => 'Belum ada barang.',
            'payment.in' => 'Potong gaji hanya oleh Kepala: simpan sebagai Kredit, Kepala memindahkannya di Siapa Berutang.'],
            ['date' => 'tanggal', 'contact_id' => 'pembeli', 'payment' => 'pembayaran', 'lines' => 'barang', 'lines.*.item_id' => 'barang', 'lines.*.qty' => 'qty']);

        $sale = Sale::ring($company->id, $data + ($data['payment'] === 'potong' ? ['potong_by' => $request->user()->id] : []), $data['lines']);

        return back()->with('success', "{$sale->number} tersimpan · ".Sale::PAYMENTS[$sale->payment].' · Rp '.number_format($sale->total, 0, ',', '.'));
    }

    /** A buyer who isn't in Kontak yet, added without leaving the cashier. */
    public function buyer(Request $request)
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:20', 'unique:contacts,code'],
            'name' => ['required', 'string', 'max:100'],
            'role' => ['required', Rule::in(['staff', 'driver', 'mechanic'])],
        ], [], ['code' => 'kode', 'name' => 'nama', 'role' => 'peran']);
        $contact = Contact::create(['code' => mb_strtoupper($data['code']), 'name' => $data['name'], "is_{$data['role']}" => true]);

        return back()->with('success', "Pembeli {$contact->label} ditambahkan.");
    }
}
