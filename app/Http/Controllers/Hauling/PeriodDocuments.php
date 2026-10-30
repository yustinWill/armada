<?php

namespace App\Http\Controllers\Hauling;

use App\Models\Period;
use App\Services\Hauling\Periods;
use App\Services\Kantin\Debts;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** What the period screens share: the period picker and "make this period's documents". */
trait PeriodDocuments
{
    protected function periodOptions(): array
    {
        return collect(Periods::options())->map(fn ($label, $id) => ['value' => (string) $id, 'label' => $label])->values()->all();
    }

    /** Run $generate(Period, kantin contact ids) -> how many documents were made, and say so. */
    protected function generateFor(Request $request, string $noun, callable $generate)
    {
        $data = $request->validate(['period_id' => ['required', 'integer'], 'kantin' => ['array'], 'kantin.*' => ['integer']]);
        $made = $generate($period = Period::findOrFail($data['period_id']), array_map('intval', $data['kantin'] ?? []));

        return back()->with($made ? 'success' : 'error', $made
            ? "{$made} {$noun} dibuat untuk {$period->name}."
            : "Tidak ada {$noun} baru: semua ritase {$period->name} sudah masuk.");
    }

    /**
     * Who in ?kantin_period='s pay run still owes the kantin, for the generate dialog to offer "potong utang kantin"
     * per person; $contactIds(Period) = the people the run would pay.
     */
    protected function kantinPeople(Request $request, callable $contactIds)
    {
        return Inertia::optional(function () use ($request, $contactIds) {
            $period = Period::find($request->query('kantin_period'));

            return $period ? ['period' => (string) $period->id, 'people' => Debts::people($contactIds($period), $period->ends_on->toDateString())] : null;
        });
    }
}
