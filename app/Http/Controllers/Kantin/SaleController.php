<?php

namespace App\Http\Controllers\Kantin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Kantin\Sale;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Inertia\Inertia;
use RuntimeException;

/** Penjualan: every sale the Kasir rang. A sale is never edited: cancel it (stock back, potong row gone) and ring it again. */
class SaleController extends Controller
{
    public function index(Request $request)
    {
        $tab = in_array($request->query('tab'), ['all', 'cash', 'credit', 'open', 'potong'], true) ? $request->query('tab') : 'all';
        $query = Sale::with('contact', 'lines.item', 'deduction')
            ->when(in_array($tab, ['cash', 'credit', 'potong'], true), fn ($q) => $q->where('payment', $tab))
            ->when($tab === 'open', fn ($q) => $q->openCredit())
            ->when($request->query('from'), fn ($q, $d) => $q->where('date', '>=', $d))
            ->when($request->query('until'), fn ($q, $d) => $q->where('date', '<=', $d))
            // searched here, not by TableQuery: its dotted (relation) columns crash on a Stringable relation name (base)
            ->when(trim((string) $request->query('q')), fn ($q, $s) => $q->where(fn ($w) => $w->where('number', 'like', "%{$s}%")
                ->orWhereHas('contact', fn ($c) => $c->where('code', 'like', "%{$s}%")->orWhere('name', 'like', "%{$s}%"))));

        $sales = TableQuery::paginate($query, $request, [], ['date', 'number', 'total'], 'number');

        return Inertia::render('kantin/sales/index', [
            'sales' => $sales->through(fn (Sale $s) => self::row($s)),
            'sum' => (float) $query->reorder()->sum('total'),
            'counts' => ['open' => Sale::openCredit()->count()],
            'filters' => $request->only('tab', 'q', 'from', 'until', 'sort', 'dir') + ['tab' => $tab],
        ]);
    }

    /** One sale as the tables (Penjualan, Kasir's day list) show it. */
    public static function row(Sale $s): array
    {
        return [
            'id' => $s->id, 'number' => $s->number, 'date' => $s->date->toDateString(), 'dateLabel' => $s->date->translatedFormat('j M Y'),
            'buyer' => $s->contact?->label, 'items' => $s->lines->map(fn ($l) => $l->item->name.' ×'.(float) $l->qty)->join(', '),
            'payment' => $s->payment, 'status' => $s->statusLabel(), 'total' => $s->total, 'hpp' => $s->hpp,
        ];
    }

    public function show(Company $company, Sale $sale)
    {
        $sale->load('contact', 'lines.item', 'deduction', 'potongBy');

        return Inertia::render('kantin/sales/show', ['sale' => self::row($sale) + [
            'margin' => $sale->total - $sale->hpp,
            'createdAt' => $sale->created_at->translatedFormat('j M Y H:i'),
            'settled' => (bool) $sale->deduction?->settled_at,
            'potongBy' => $sale->potongBy ? $sale->potongBy->name.' · '.$sale->potong_at->translatedFormat('j M Y H:i') : null,
            'lines' => $sale->lines->map(fn ($l) => [
                'id' => $l->id, 'item' => $l->item->label, 'qty' => $l->qty, 'price' => $l->price, 'amount' => $l->amount, 'cost' => $l->cost, 'hpp' => $l->hpp,
            ]),
        ]]);
    }

    public function destroy(Request $request, Company $company, Sale $sale)
    {
        try {
            $sale->void();
        } catch (RuntimeException $e) {
            return back()->with('error', $e->getMessage());
        }
        $done = "{$sale->number} dibatalkan. Stok kembali".($sale->payment === 'potong' ? ' dan potong gajinya dihapus.' : '.');

        return $request->boolean('to_list') ? to_route('kantin.sales.index', ['company' => $company->code])->with('success', $done) : back()->with('success', $done);
    }
}
