<?php

namespace App\Http\Controllers\Shared;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Period;
use App\Services\Hauling\Leasing;
use App\Services\PeriodClose;
use App\Support\BusinessTime;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** The company's pay and settlement periods (default 1–15 and 16–end of month). */
class PeriodController extends Controller
{
    public function index(Request $request)
    {
        return Inertia::render('shared/periods/index', [
            'periods' => TableQuery::paginate(Period::query(), $request, ['code', 'name'], ['starts_on', 'code'], 'starts_on')
                ->through(fn (Period $p) => [
                    'id' => $p->id, 'code' => $p->code, 'name' => $p->name,
                    'startsOn' => $p->starts_on->toDateString(), 'endsOn' => $p->ends_on->toDateString(),
                    'starts' => $p->starts_on->translatedFormat('j M Y'), 'ends' => $p->ends_on->translatedFormat('j M Y'),
                    'days' => (int) $p->starts_on->diffInDays($p->ends_on) + 1, 'locked' => $p->isLocked(),
                ]),
            'next' => Period::nextHalf(Period::orderByDesc('ends_on')->first()),
            'lockedUntil' => $request->route('company')->locked_until?->toDateString(),
            'lockedLabel' => $request->route('company')->locked_until?->translatedFormat('j M Y'),
            'filters' => ['q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir')],
        ]);
    }

    private function validated(Request $request, Company $company, ?Period $period = null): array
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:20', Rule::unique('periods', 'code')->where('company_id', $company->id)->ignore($period)],
            'name' => ['required', 'string', 'max:100'],
            'starts_on' => ['required', 'date'],
            'ends_on' => ['required', 'date', 'after_or_equal:starts_on'],
        ], [], ['code' => 'kode', 'name' => 'nama', 'starts_on' => 'mulai', 'ends_on' => 'sampai']);
        // a period is always half a month (user, 2026-11-26): 1–14 or 15–end of the same month
        if ($period && $period->starts_on->toDateString() === Carbon::parse($data['starts_on'])->toDateString() && $period->ends_on->toDateString() === Carbon::parse($data['ends_on'])->toDateString()) {
            return $data; // dates untouched (a rename, or an older period cut otherwise): leave as it is
        }
        $start = Carbon::parse($data['starts_on']);
        $end = Carbon::parse($data['ends_on']);
        $half = $start->day === 1 ? $start->copy()->day(14) : ($start->day === 15 ? $start->copy()->endOfMonth() : null);
        if (! $half || ! $half->isSameDay($end)) {
            throw ValidationException::withMessages(['starts_on' => 'Periode selalu setengah bulan: tanggal 1–14 atau 15–akhir bulan.']);
        }

        return $data;
    }

    public function store(Request $request, Company $company)
    {
        $period = Period::create($this->validated($request, $company));

        return back()->with('success', "Periode {$period->name} ditambahkan.");
    }

    /** Tanggal penguncian (App\Models\Concerns\LockedByDate); empty = nothing locked. */
    public function lock(Request $request, Company $company)
    {
        $data = $request->validate(['locked_until' => ['nullable', 'date', 'before_or_equal:'.BusinessTime::today()->toDateString()]],
            ['locked_until.before_or_equal' => 'Tanggal penguncian tidak boleh setelah hari ini.'], ['locked_until' => 'tanggal penguncian']);
        $company->update(['locked_until' => $data['locked_until'] ?? null]);
        $closed = Leasing::close($company); // the periods this closes count their leasing off the sisa

        return back()->with('success', $company->locked_until
            ? "{$company->name} dikunci sampai {$company->locked_until->translatedFormat('j M Y')}.".($closed ? " Leasing {$closed} periode dicatat dan dikurangi dari sisa leasing truk." : '')
            : "Penguncian {$company->name} dibuka.");
    }

    /** Before Simpan: the leasing a lock date charges, what it would block still to do, and what moving it back leaves stale; a bad date previews nothing. */
    public function lockPreview(Request $request, Company $company)
    {
        $until = $request->query('locked_until');

        if (! is_string($until) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $until) || $until > BusinessTime::today()->toDateString()) {
            return response()->json(['leasing' => [], 'missing' => [], 'made' => []]);
        }

        return response()->json(['leasing' => Leasing::preview($company, $until), 'missing' => PeriodClose::missing($company, $until), 'made' => PeriodClose::made($company, $until)]);
    }

    public function update(Request $request, Company $company, Period $period)
    {
        $period->update($this->validated($request, $company, $period));

        return back()->with('success', "Periode {$period->name} disimpan.");
    }
}
