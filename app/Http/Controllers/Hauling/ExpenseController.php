<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Services\Hauling\Periods;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Biaya Lain: road costs per truck; Bengkel WSTA bills arrive from work orders and are read-only here. */
class ExpenseController extends Controller
{
    public function index(Request $request, Company $company)
    {
        $period = $request->filled('period') ? Periods::find($request->query('period')) : null;
        $query = Expense::with('truck', 'trip')
            ->when($request->filled('kind'), fn ($q) => $q->where('kind', $request->query('kind')))
            ->when($period, fn ($q) => $q->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()]));
        $total = (clone $query)->sum('amount');

        return Inertia::render('hauling/expenses/index', [
            'expenses' => TableQuery::paginate($query, $request, ['number', 'note', 'truck.code'], ['date', 'amount'], 'date')
                ->through(fn (Expense $e) => [
                    'id' => $e->id, 'number' => $e->number, 'date' => $e->date->toDateString(), 'dateLabel' => $e->date->translatedFormat('j M Y'),
                    'truckId' => $e->truck_id, 'truck' => $e->truck->code, 'kind' => $e->kind, 'kindLabel' => Expense::KINDS[$e->kind],
                    'tripId' => $e->trip_id, 'trip' => $e->trip?->number, 'amount' => $e->amount, 'note' => $e->note, 'fromWorkshop' => $e->work_order_id !== null,
                ]),
            'total' => $total,
            'filters' => $request->only('q', 'period', 'kind', 'sort', 'dir'),
            'periods' => collect(Periods::options())->map(fn ($label, $id) => ['value' => (string) $id, 'label' => $label])->values(),
            'kinds' => collect(Expense::KINDS)->map(fn ($label, $value) => compact('value', 'label'))->values(),
            'trucks' => fn () => Truck::with('partner')->where('active', true)->orderBy('code')->get()->map(fn ($t) => ['value' => $t->id, 'label' => $t->label]),
            'trips' => fn () => Trip::where('date', '>=', now()->subDays(45)->toDateString())->orderByDesc('date')->get(['id', 'number', 'date', 'truck_id'])
                ->map(fn ($t) => ['value' => $t->id, 'label' => "{$t->number} · {$t->date->translatedFormat('j M')}", 'truckId' => $t->truck_id]),
        ]);
    }

    private function validated(Request $request, Company $company): array
    {
        return $request->validate([
            'date' => ['required', 'date'],
            'truck_id' => ['required', Rule::exists('trucks', 'id')->where('company_id', $company->id)],
            'kind' => ['required', Rule::in(array_diff(array_keys(Expense::KINDS), ['workshop']))],
            'amount' => ['required', 'numeric', 'min:1'],
            'trip_id' => ['nullable', Rule::exists('hauling_trips', 'id')->where('company_id', $company->id)->where('truck_id', $request->integer('truck_id'))],
            'note' => ['nullable', 'string', 'max:255'],
        ], [], ['date' => 'tanggal', 'truck_id' => 'truk', 'kind' => 'jenis', 'amount' => 'jumlah', 'trip_id' => 'ritase']);
    }

    public function store(Request $request, Company $company)
    {
        $expense = Expense::record($this->validated($request, $company), $company->id);

        return back()->with('success', "Biaya {$expense->number} dicatat.");
    }

    public function update(Request $request, Company $company, Expense $expense)
    {
        abort_if($expense->work_order_id, 409, 'Tagihan bengkel diubah dari work order-nya.');
        $expense->update($this->validated($request, $company));

        return back()->with('success', "Biaya {$expense->number} diperbarui.");
    }

    public function destroy(Company $company, Expense $expense)
    {
        abort_if($expense->work_order_id, 409, 'Tagihan bengkel dihapus dari work order-nya.');
        $expense->delete();

        return back()->with('success', "Biaya {$expense->number} dihapus.");
    }
}
