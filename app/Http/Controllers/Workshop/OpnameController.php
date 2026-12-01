<?php

namespace App\Http\Controllers\Workshop;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Item;
use App\Models\Workshop\Opname;
use App\Services\Numbers;
use App\Support\BusinessTime;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** Stock opname of the workshop or the kantin: count the goods, post the differences as adjustments at the average HPP of the count date (Opname::post). */
class OpnameController extends Controller
{
    public function index(Request $request)
    {
        return Inertia::render('workshop/opnames/index', [
            'opnames' => TableQuery::paginate(Opname::withCount('lines'), $request, ['number', 'counted_by'], ['date', 'number', 'value'], 'date')
                ->through(fn (Opname $o) => [
                    'id' => $o->id, 'number' => $o->number, 'date' => $o->date->translatedFormat('j M Y'), 'countedBy' => $o->counted_by,
                    'lines' => $o->lines_count, 'value' => $o->value,
                ]),
            'filters' => ['q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir')],
        ]);
    }

    public function create()
    {
        return Inertia::render('workshop/opnames/create', [
            'parts' => Item::where('kind', '!=', 'service')->withSum('movements as on_hand', 'qty')->orderBy('name')->get()
                ->map(fn (Item $i) => ['id' => $i->id, 'label' => $i->label, 'onHand' => (float) $i->on_hand]),
        ]);
    }

    public function store(Request $request, Company $company)
    {
        $data = $request->validate([
            'date' => ['required', 'date', 'before_or_equal:'.BusinessTime::today()->toDateString()],
            'counted_by' => ['nullable', 'string', 'max:255'],
            'counts' => ['array'],
            'counts.*.item_id' => ['required', Rule::exists('items', 'id')->where('company_id', $company->id)->where(fn ($q) => $q->where('kind', '!=', 'service'))],
            'counts.*.counted' => ['nullable', 'numeric', 'min:0'],
        ], [], ['date' => 'tanggal hitung', 'counted_by' => 'dihitung oleh', 'counts.*.counted' => 'hitung fisik']);
        $counts = collect($data['counts'] ?? [])->filter(fn ($c) => filled($c['counted'] ?? null));
        if ($counts->isEmpty()) {
            throw ValidationException::withMessages(['counts' => 'Isi hitung fisik minimal satu barang.']);
        }

        $opname = DB::transaction(function () use ($data, $counts, $company) {
            $opname = Opname::create(Arr::only($data, ['date', 'counted_by']) + ['number' => Numbers::next(Opname::class, $company->id, 'OP', $data['date'])]);
            foreach ($counts as $c) {
                $opname->lines()->create(['item_id' => $c['item_id'], 'counted_qty' => $c['counted'], 'system_qty' => 0, 'diff' => 0]);
            }
            $opname->post();

            return $opname;
        });

        return redirect()->route('shared.opnames.show', ['company' => $company->code, 'opname' => $opname])->with('success', "Stok opname {$opname->number} diposting.");
    }

    public function show(Company $company, Opname $opname)
    {
        $opname->load('lines.item');

        return Inertia::render('workshop/opnames/show', ['opname' => [
            'number' => $opname->number, 'date' => $opname->date->translatedFormat('j M Y'), 'countedBy' => $opname->counted_by, 'value' => $opname->value,
            'lines' => $opname->lines->map(fn ($l) => [
                'id' => $l->id, 'item' => $l->item->label, 'itemId' => $l->item_id, 'system' => $l->system_qty, 'counted' => $l->counted_qty, 'diff' => $l->diff,
                'unitCost' => $l->unit_cost, 'value' => $l->diff * $l->unit_cost,
            ]),
        ]]);
    }
}
