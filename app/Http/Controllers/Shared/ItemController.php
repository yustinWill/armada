<?php

namespace App\Http\Controllers\Shared;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Item;
use App\Models\StockMovement;
use App\Support\Access;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Parts, services and canteen goods with stock on hand and moving-average HPP (App\Services\Stock); the detail page is the stock card. */
class ItemController extends Controller
{
    /** Where a movement's document opens: [route, parameter]. Each source only occurs in the company that has its page. */
    private const DOCUMENTS = [
        'purchase' => ['shared.purchases.show', 'purchase'], 'work_order' => ['workshop.work-orders.show', 'workOrder'],
        'sale' => ['kantin.sales.show', 'sale'], 'adjustment' => ['workshop.opnames.show', 'opname'],
    ];

    public function index(Request $request, Company $company)
    {
        $kind = array_key_exists((string) $request->query('kind'), Item::KINDS) ? $request->query('kind') : null;
        $costs = Access::allows($request->user(), $company, 'reports'); // Kasir: stock and selling prices only
        $flag = in_array($request->query('flag'), $costs ? ['low', 'no_cost'] : ['low'], true) ? $request->query('flag') : null;
        $query = Item::query()->withSum('movements as on_hand', 'qty')->withSum('movements as stock_value', 'value')
            ->when($kind, fn ($q) => $q->where('kind', $kind))
            ->when($flag, fn ($q) => $q->where('kind', '!=', 'service'))
            ->when($flag === 'low', fn ($q) => $q->whereRaw('COALESCE((SELECT SUM(qty) FROM stock_movements m WHERE m.item_id = items.id), 0) <= items.min_stock'))
            ->when($flag === 'no_cost', fn ($q) => $q->where('buy_price', 0));

        return Inertia::render('shared/items/index', [
            'items' => TableQuery::paginate($query, $request, ['code', 'name'], ['code', 'name', 'on_hand', 'sell_price', ...($costs ? ['stock_value'] : [])], 'name', 'asc')
                ->through(fn (Item $i) => ! $costs ? Arr::except(self::row($i), ['buyPrice', 'stockValue']) : self::row($i) + ['avg' => $i->on_hand > 0 ? round($i->stock_value / $i->on_hand, 2) : $i->buy_price]), // Stock::average for the page at once
            'stockValue' => $costs ? (float) StockMovement::sum('value') : null,
            'filters' => ['kind' => $kind, 'flag' => $flag, 'q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir')],
            'options' => self::options($company),
        ]);
    }

    private static function row(Item $i): array
    {
        return [
            'id' => $i->id, 'code' => $i->code, 'name' => $i->name, 'label' => $i->label, 'kind' => $i->kind, 'unit' => $i->unit,
            'buyPrice' => $i->buy_price, 'sellPrice' => $i->sell_price, 'minStock' => $i->min_stock, 'serviceItemId' => $i->service_item_id,
            'packUnit' => $i->pack_unit, 'packSize' => $i->pack_size,
            'onHand' => (float) $i->on_hand, 'stockValue' => (float) $i->stock_value,
        ];
    }

    /** Kartu stok: every movement with the running quantity, value and average, summed over all of the item's rows before filtering. */
    public function show(Request $request, Company $company, Item $item)
    {
        $source = array_key_exists((string) $request->query('source'), StockMovement::SOURCES) ? $request->query('source') : null;
        $running = $item->movements()->select('stock_movements.*')
            ->selectRaw('SUM(qty) OVER (ORDER BY date, id) AS balance_qty, SUM(value) OVER (ORDER BY date, id) AS balance_value');
        $query = StockMovement::fromSub($running, 'stock_movements')->when($source, fn ($q) => $q->where('source', $source));
        $item->loadSum('movements as on_hand', 'qty')->loadSum('movements as stock_value', 'value');

        return Inertia::render('shared/items/show', [
            'item' => self::row($item) + ['avg' => $item->averageCost(), 'kindLabel' => Item::KINDS[$item->kind] ?? $item->kind],
            'movements' => TableQuery::paginate($query, $request, ['note'], ['date'], 'date', 'asc')
                ->through(fn (StockMovement $m) => [
                    'id' => $m->id, 'date' => $m->date->translatedFormat('j M Y'), 'source' => $m->source, 'note' => $m->note,
                    'href' => $m->source_id && ([$r, $param] = self::DOCUMENTS[$m->source] ?? [null, null]) && Route::has($r)
                        ? route($r, ['company' => $company->code, $param => $m->source_id]) : null,
                    'qty' => $m->qty, 'unitCost' => $m->unit_cost, 'balanceQty' => (float) $m->balance_qty,
                    'balanceValue' => (float) $m->balance_value, 'avg' => $m->balance_qty > 0 ? round($m->balance_value / $m->balance_qty, 2) : null,
                ]),
            'filters' => ['source' => $source, 'q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir')],
            'sources' => StockMovement::SOURCES,
            'options' => self::options($company),
        ]);
    }

    /** What the item form picks from: the kantin sells goods, the workshop mostly parts; a part's default service. */
    private static function options(Company $company): array
    {
        return [
            'kinds' => Item::KINDS, 'defaultKind' => $company->code === Company::KANTIN ? 'goods' : 'part',
            'services' => Item::where('kind', 'service')->orderBy('name')->get()->map(fn (Item $i) => ['value' => $i->id, 'label' => $i->label, 'price' => $i->sell_price]),
        ];
    }

    private function validated(Request $request, Company $company, ?Item $item = null): array
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', Rule::unique('items', 'code')->where('company_id', $company->id)->ignore($item)],
            'name' => ['required', 'string', 'max:255'],
            'kind' => ['required', Rule::in(array_keys(Item::KINDS))],
            'unit' => ['required', 'string', 'max:20'],
            'buy_price' => ['required', 'numeric', 'min:0'],
            'sell_price' => ['required', 'numeric', 'min:0'],
            'min_stock' => ['required', 'numeric', 'min:0'],
            'service_item_id' => ['nullable', Rule::exists('items', 'id')->where('company_id', $company->id)->where('kind', 'service')],
            'pack_unit' => ['nullable', 'string', 'max:20'],
            'pack_size' => ['nullable', 'required_with:pack_unit', 'numeric', 'gt:1'],
        ], ['pack_size.required_with' => 'Isi per satuan beli wajib diisi.', 'pack_size.gt' => 'Isi per satuan beli harus lebih dari 1.'], ['code' => 'kode', 'name' => 'nama', 'kind' => 'jenis', 'unit' => 'satuan', 'buy_price' => 'harga beli', 'sell_price' => 'harga jual',
            'min_stock' => 'stok minimum', 'service_item_id' => 'jasa pasang', 'pack_unit' => 'satuan beli', 'pack_size' => 'isi per satuan beli']);
        $pack = $data['kind'] !== 'service' && filled($data['pack_unit'] ?? null); // a service is never bought; no unit = no pack

        return [
            'service_item_id' => $data['kind'] === 'service' ? null : ($data['service_item_id'] ?? null), // a service brings no other service
            'pack_unit' => $pack ? mb_strtolower(trim($data['pack_unit'])) : null, 'pack_size' => $pack ? $data['pack_size'] : null,
        ] + $data;
    }

    public function store(Request $request, Company $company)
    {
        $item = Item::create($this->validated($request, $company));

        return back()->with('success', "Barang {$item->label} ditambahkan.");
    }

    public function update(Request $request, Company $company, Item $item)
    {
        $item->update($this->validated($request, $company, $item));

        return back()->with('success', "Barang {$item->label} disimpan.");
    }
}
