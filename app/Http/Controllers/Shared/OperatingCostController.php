<?php

namespace App\Http\Controllers\Shared;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Shared\OperatingCost;
use App\Support\Scope;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Biaya Operasional of Bengkel and Kantin: running costs (listrik, sewa, …) that reach Laba Rugi as beban. */
class OperatingCostController extends Controller
{
    public function index(Request $request, Company $company)
    {
        [$view, $period, $from, $to] = Scope::read($request, 'all');
        $query = OperatingCost::query()
            ->when($request->filled('kind'), fn ($q) => $q->where('kind', $request->query('kind')))
            ->when($from, fn ($q) => $q->whereBetween('date', [$from, $to]));
        $total = (clone $query)->sum('amount');

        return Inertia::render('shared/costs/index', [
            'costs' => TableQuery::paginate($query, $request, ['number', 'note'], ['date', 'amount'], 'date')
                ->through(fn (OperatingCost $c) => [
                    'id' => $c->id, 'number' => $c->number, 'date' => $c->date->toDateString(), 'dateLabel' => $c->date->translatedFormat('j M Y'),
                    'kind' => $c->kind, 'kindLabel' => OperatingCost::KINDS[$c->kind], 'amount' => $c->amount, 'note' => $c->note,
                ]),
            'total' => $total,
            'filters' => $request->only('q', 'kind', 'sort', 'dir', 'view', 'period', 'from', 'to'),
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            'kinds' => collect(OperatingCost::KINDS)->map(fn ($label, $value) => compact('value', 'label'))->values(),
        ]);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'date' => ['required', 'date'],
            'kind' => ['required', Rule::in(array_keys(OperatingCost::KINDS))],
            'amount' => ['required', 'numeric', 'min:1'],
            'note' => ['nullable', 'string', 'max:255'],
        ], [], ['date' => 'tanggal', 'kind' => 'jenis', 'amount' => 'jumlah', 'note' => 'keterangan']);
    }

    public function store(Request $request, Company $company)
    {
        $cost = OperatingCost::record($this->validated($request), $company->id);

        return back()->with('success', "Biaya {$cost->number} dicatat.");
    }

    public function update(Request $request, Company $company, OperatingCost $operatingCost)
    {
        $operatingCost->update($this->validated($request));

        return back()->with('success', "Biaya {$operatingCost->number} diperbarui.");
    }

    public function destroy(Company $company, OperatingCost $operatingCost)
    {
        $operatingCost->delete();

        return back()->with('success', "Biaya {$operatingCost->number} dihapus.");
    }
}
