<?php

namespace App\Services;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\Settlement;
use App\Models\Hauling\Slip;
use App\Models\Hauling\Trip;
use App\Models\Period;
use App\Models\Shared\PaySlip;
use App\Models\Workshop\Commission;
use App\Services\Hauling\TruckProfit;
use App\Services\Workshop\Commissions;
use App\Support\BusinessTime;
use Illuminate\Database\Eloquent\Collection;

/**
 * The lock dialog's close checklist (user, 2026-11-16). A period's documents (slip sopir, settlement, tagihan, gaji,
 * komisi) are dated its last day, so once it is locked none can be made, and an open Surat Tugas can't be finished:
 * missing() lists what is still to do in the periods a new lock date closes. A document made is a copy of its
 * period's numbers, never recalculated: made() lists them in the periods moving the lock back reopens, since an edit
 * there won't reach them. Run on a company page (Company::CURRENT bound: payroll and commissions read its roster).
 */
class PeriodClose
{
    /** Days after a period's end before the Dasbor and Periode page remind that it isn't locked yet. */
    public const GRACE_DAYS = 7;

    /**
     * Closing is optional (user, 2026-11-23), so remind instead: the periods that ended GRACE_DAYS ago or more and
     * are still unlocked, the lock date that would close them, and how many checklist items are still open.
     *
     * @return ?array{periods: string[], until: string, untilLabel: string, open: int}
     */
    public static function overdue(Company $company): ?array
    {
        $periods = Period::withoutGlobalScopes()->where('company_id', $company->id)
            ->where('ends_on', '<=', BusinessTime::today()->subDays(self::GRACE_DAYS)->toDateString())
            ->when($company->locked_until, fn ($q, $d) => $q->where('ends_on', '>', $d->toDateString()))->orderBy('starts_on')->get();
        if ($periods->isEmpty()) {
            return null;
        }
        $until = $periods->last()->ends_on;

        return ['periods' => $periods->pluck('name')->all(), 'until' => $until->toDateString(), 'untilLabel' => $until->translatedFormat('j M Y'),
            'open' => count(self::missing($company, $until->toDateString()))];
    }

    /** @return list<array{period: string, label: string, names: string[], route: string}> */
    public static function missing(Company $company, string $until): array
    {
        $out = [];
        foreach (self::periods($company->id, $company->locked_until?->toDateString(), $until) as $p) {
            $trips = Trip::withoutGlobalScopes()->where('company_id', $company->id)->whereBetween('date', [$p->starts_on->toDateString(), $p->ends_on->toDateString()]);
            $done = (clone $trips)->where('status', 'done')->whereNull('source'); // what Slip/Invoice::generate pick up
            $partners = TruckProfit::forPeriod($p, carry: false)->reject(fn ($r) => $r['own'])->pluck('partner_id')->unique();
            $todo = [
                ['Surat Tugas belum selesai', (clone $trips)->where('status', 'open')->orderBy('number')->pluck('number'), 'hauling.trips.index'],
                ['Slip sopir', self::names((clone $done)->whereNull('slip_id')->pluck('driver_id')->diff(Slip::withoutGlobalScopes()->where('period_id', $p->id)->pluck('driver_id'))), 'hauling.slips.index'],
                ['Settlement mitra', self::names($partners->diff(Settlement::withoutGlobalScopes()->where('period_id', $p->id)->pluck('partner_id'))), 'hauling.settlements.index'],
                ['Tagihan pelanggan', self::names((clone $done)->whereNull('invoice_id')->pluck('customer_id')), 'hauling.invoices.index'],
                ['Gaji karyawan', Payroll::forPeriod($p)->reject(fn ($r) => $r['posted'])->pluck('employee'), 'shared.payroll.index'],
                ['Komisi mekanik', Commissions::forPeriod($p)->filter(fn ($r) => ! $r['posted'] && $r['share'] > 0)->map(fn ($r) => $r['mechanic']), 'workshop.commissions.index'],
            ];
            foreach ($todo as [$label, $names, $route]) {
                if ($names->isNotEmpty()) {
                    $out[] = ['period' => $p->name, 'label' => $label, 'names' => $names->values()->all(), 'route' => $route];
                }
            }
        }

        return $out;
    }

    /** @return list<array{period: string, docs: string[]}> */
    public static function made(Company $company, string $until): array
    {
        $periods = $company->locked_until ? self::periods($company->id, $until, $company->locked_until->toDateString()) : new Collection;
        $count = fn (string $model) => $model::withoutGlobalScopes()->whereIn('period_id', $periods->pluck('id'))->groupBy('period_id')->selectRaw('period_id, COUNT(*) n')->pluck('n', 'period_id');
        $docs = collect(['slip sopir' => Slip::class, 'settlement mitra' => Settlement::class, 'tagihan' => Invoice::class, 'slip gaji' => PaySlip::class, 'komisi mekanik' => Commission::class])->map($count);

        return $periods->map(fn (Period $p) => ['period' => $p->name, 'docs' => $docs->filter(fn ($n) => isset($n[$p->id]))->map(fn ($n, $label) => "{$n[$p->id]} {$label}")->values()->all()])
            ->filter(fn ($p) => $p['docs'])->values()->all();
    }

    /** The company's periods ending in ($after, $until], oldest first. */
    private static function periods(int $company, ?string $after, string $until): Collection
    {
        return Period::withoutGlobalScopes()->where('company_id', $company)->where('ends_on', '<=', $until)
            ->when($after, fn ($q) => $q->where('ends_on', '>', $after))->orderBy('starts_on')->get();
    }

    private static function names($ids): \Illuminate\Support\Collection
    {
        return Contact::whereKey($ids->filter()->unique())->orderBy('code')->get()->map->label;
    }
}
