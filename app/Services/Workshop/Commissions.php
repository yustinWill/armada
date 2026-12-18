<?php

namespace App\Services\Workshop;

use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Period;
use App\Models\Workshop\Commission;
use App\Models\Workshop\LineMechanic;
use App\Models\Workshop\MechanicRecap;
use App\Models\Workshop\WorkOrder;
use App\Services\Kantin\Debts;
use App\Support\BusinessTime;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Mechanic commission per period: WorkOrder::MECHANIC_SHARE × each service fee they worked on, split by the line's
 * share (even between its mechanics), plus the pre-system recap. Posting freezes it as payable and nets the
 * mechanic's open potong rows (any company), like a pay slip, plus their open kantin kredit when ticked (Kantin\Debts).
 */
class Commissions
{
    /** The latest started period of $companyId that has finished work orders, else the latest started one: the default for period filters. */
    public static function defaultPeriod(int $companyId): ?Period
    {
        $started = Period::withoutGlobalScopes()->where('company_id', $companyId)->where('starts_on', '<=', BusinessTime::today()->toDateString())->orderByDesc('starts_on')->get();

        return $started->first(fn (Period $p) => WorkOrder::withoutGlobalScopes()->where('company_id', $companyId)->whereNull('source')
            ->whereBetween('date', [$p->starts_on->toDateString(), $p->ends_on->toDateString()])->exists()) ?? $started->first();
    }

    /** Keyed by mechanic id: mechanic, service_lines, days, occupancy, fees, share, deductions, net, kantin (open kantin kredit, not yet posted), posted, paid. */
    public static function forPeriod(Period $period): Collection
    {
        $from = $period->starts_on->toDateString();
        $to = $period->ends_on->toDateString();
        $periodDays = $period->starts_on->diffInDays($period->ends_on) + 1;

        $work = LineMechanic::query()
            ->join('workshop_work_order_lines as l', 'l.id', '=', 'workshop_line_mechanics.line_id')
            ->join('workshop_work_orders as w', 'w.id', '=', 'l.work_order_id')
            ->where('w.company_id', $period->company_id)->whereBetween('w.date', [$from, $to])
            ->groupBy('workshop_line_mechanics.contact_id')
            ->selectRaw('workshop_line_mechanics.contact_id, COUNT(*) n, COUNT(DISTINCT w.date) days, SUM(l.amount * workshop_line_mechanics.share) fees')
            ->toBase()->get()->keyBy('contact_id');
        $recaps = MechanicRecap::where('period_id', $period->id)->get()->keyBy('contact_id');
        $posted = Commission::where('period_id', $period->id)->get()->keyBy('contact_id');
        // this Bengkel's mechanics, and anyone with work, a recap or a posted commission here this period
        $mechanics = Contact::mechanicsOf($period->company_id, $work->keys()->merge($recaps->keys())->merge($posted->keys()))->orderBy('code')->get();
        $kantin = collect(Debts::people($mechanics->pluck('id')->diff($posted->keys()), $to))->pluck('amount', 'id');

        return $mechanics->mapWithKeys(function (Contact $m) use ($work, $recaps, $posted, $periodDays, $to, $kantin) {
            if (! $m->active && ! isset($work[$m->id]) && ! isset($recaps[$m->id]) && ! isset($posted[$m->id])) {
                return []; // left, and nothing to pay this period
            }
            $w = $work[$m->id] ?? null;
            $r = $recaps[$m->id] ?? null;
            $c = $posted[$m->id] ?? null;
            $lines = $c->service_lines ?? (int) ($w->n ?? 0) + (int) ($r->service_lines ?? 0);
            $days = $c->days_worked ?? min($periodDays, (int) ($w->days ?? 0) + (int) ($r->days_worked ?? 0));
            $share = $c->share ?? round((float) ($w->fees ?? 0) * WorkOrder::MECHANIC_SHARE + (float) ($r->share ?? 0), 2);
            $deductions = $c->deductions ?? (float) self::openDeductions($m->id, $to)->sum('amount');

            return [$m->id => [
                'id' => $m->id, 'mechanic' => $m->label, 'service_lines' => $lines, 'days' => $days, 'occupancy' => $days / $periodDays,
                'fees' => (float) ($w->fees ?? 0), 'recap' => (float) ($r->share ?? 0), 'share' => $share,
                'deductions' => $deductions, 'net' => $c->net ?? $share - $deductions, 'kantin' => (float) ($kantin[$m->id] ?? 0),
                'posted' => (bool) $c, 'paid' => (bool) $c?->paid_at, 'commission_id' => $c?->id,
            ]];
        });
    }

    /** Freeze every not-yet-posted mechanic with a share; $kantin = mechanics whose open kantin kredit is deducted too. Returns how many were posted. */
    public static function post(Period $period, array $kantin = []): int
    {
        return DB::transaction(function () use ($period, $kantin) {
            $to = $period->ends_on->toDateString();
            $rows = self::forPeriod($period)->filter(fn ($r) => ! $r['posted'] && $r['share'] > 0);
            foreach ($rows as $r) {
                if (in_array($r['id'], $kantin)) {
                    Debts::include($r['id'], $to);
                }
                $deductions = (float) self::openDeductions($r['id'], $to)->sum('amount');
                $commission = Commission::create([
                    'company_id' => $period->company_id, 'period_id' => $period->id, 'contact_id' => $r['id'],
                    'service_lines' => $r['service_lines'], 'days_worked' => $r['days'],
                    'share' => $r['share'], 'deductions' => $deductions, 'net' => $r['share'] - $deductions,
                ]);
                self::openDeductions($r['id'], $to)->update(['settled_at' => now(), 'settled_by' => "komisi:{$commission->id}"]);
            }

            return $rows->count();
        });
    }

    private static function openDeductions(int $contactId, string $upTo)
    {
        return Deduction::withoutGlobalScopes()->open()->where('contact_id', $contactId)->where('date', '<=', $upTo);
    }
}
