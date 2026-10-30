<?php

namespace App\Http\Controllers\Hauling;

use App\Models\Period;
use App\Services\Hauling\Periods;
use Illuminate\Http\Request;

/** What the period screens share: the period picker and "make this period's documents". */
trait PeriodDocuments
{
    protected function periodOptions(): array
    {
        return collect(Periods::options())->map(fn ($label, $id) => ['value' => (string) $id, 'label' => $label])->values()->all();
    }

    /** Run $generate(Period) -> how many documents were made, and say so. */
    protected function generateFor(Request $request, string $noun, callable $generate)
    {
        $period = Period::findOrFail($request->validate(['period_id' => ['required', 'integer']])['period_id']);
        $made = $generate($period);

        return back()->with($made ? 'success' : 'error', $made
            ? "{$made} {$noun} dibuat untuk {$period->name}."
            : "Tidak ada {$noun} baru: semua ritase {$period->name} sudah masuk.");
    }
}
