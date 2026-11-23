<?php

namespace App\Services;

use App\Models\Deduction;
use App\Models\Period;
use App\Models\Shared\Employee;
use App\Models\Shared\PaySlip;
use App\Services\Kantin\Debts;
use App\Support\BusinessTime;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Simple staff payroll of the current company (spec §4): base + overtime + bonus − deductions per period, like the sheet.
 * Posting freezes a slip per staff member and nets their open potong rows (any company) dated up to the period's end,
 * plus their open kantin kredit when ticked (Kantin\Debts), as a driver slip or a mechanic commission does.
 */
class Payroll
{
    /** The latest period that has started: the default for the page. */
    public static function defaultPeriod(): ?Period
    {
        return Period::where('starts_on', '<=', BusinessTime::today()->toDateString())->orderByDesc('starts_on')->first();
    }

    /** One row per staff member (on the roster with an active contact, or already posted): figures, posted or to post. */
    public static function forPeriod(Period $period): Collection
    {
        $to = $period->ends_on->toDateString();
        $posted = PaySlip::with('contact')->where('period_id', $period->id)->get()->keyBy('contact_id');
        // salaries are monthly: only the month's last period has a roster to post (Period::paysSalary)
        $roster = ! $period->paysSalary() ? collect() : Employee::with('contact')->get()->filter(fn (Employee $e) => $e->contact->active || $posted->has($e->contact_id))->keyBy('contact_id');
        $ids = $roster->keys()->merge($posted->keys())->unique();
        $open = self::openDeductions($ids, $to)->groupBy('contact_id')->selectRaw('contact_id, SUM(amount) amount')->pluck('amount', 'contact_id');
        $kantin = collect(Debts::people($ids->diff($posted->keys()), $to))->pluck('amount', 'id');

        return $ids->map(function ($id) use ($roster, $posted, $open, $kantin) {
            $slip = $posted[$id] ?? null;
            $contact = $slip?->contact ?? $roster[$id]->contact;

            return [
                'id' => $id, 'employee' => $contact->label, 'position' => $roster[$id]->position ?? null, 'employeeId' => $roster[$id]->id ?? null,
                'base' => $slip->base_pay ?? $roster[$id]->base_pay, 'overtime' => $slip->overtime ?? 0, 'bonus' => $slip->bonus ?? 0,
                'deductions' => $slip->deductions ?? (float) ($open[$id] ?? 0), 'kantin' => $slip ? 0 : (float) ($kantin[$id] ?? 0),
                'net' => $slip->net ?? null, 'posted' => (bool) $slip, 'paid' => (bool) $slip?->paid_at, 'slipId' => $slip?->id, 'number' => $slip?->number,
            ];
        })->sortBy('employee')->values();
    }

    /**
     * Post a slip for every roster member not yet posted.
     *
     * @param  array<int, array{overtime?: float, bonus?: float}>  $extras  by contact id
     * @param  int[]  $kantin  contact ids whose open kantin kredit is deducted too
     */
    public static function post(Period $period, array $extras, array $kantin = []): int
    {
        return DB::transaction(function () use ($period, $extras, $kantin) {
            $to = $period->ends_on->toDateString();
            $rows = self::forPeriod($period)->reject(fn ($r) => $r['posted']);
            foreach ($rows as $r) {
                if (in_array($r['id'], $kantin)) {
                    Debts::include($r['id'], $to);
                }
                $deductions = (float) self::openDeductions([$r['id']], $to)->sum('amount');
                $overtime = (float) ($extras[$r['id']]['overtime'] ?? 0);
                $bonus = (float) ($extras[$r['id']]['bonus'] ?? 0);
                $slip = PaySlip::create([
                    'company_id' => $period->company_id, 'period_id' => $period->id, 'contact_id' => $r['id'],
                    'number' => Numbers::next(PaySlip::class, $period->company_id, 'GJ', $period->ends_on),
                    'base_pay' => $r['base'], 'overtime' => $overtime, 'bonus' => $bonus, 'deductions' => $deductions,
                    'net' => $r['base'] + $overtime + $bonus - $deductions,
                ]);
                self::openDeductions([$r['id']], $to)->update(['settled_at' => now(), 'settled_by' => "gaji:{$slip->id}"]);
            }

            return $rows->count();
        });
    }

    /**
     * The period's salary cost for profit figures: posted slips at gross (base + overtime + bonus; deductions are money
     * owed back, not a lower cost), plus the base pay of active staff not yet posted as an estimate. Works without a
     * bound company (the owner pages), from the period's own company.
     *
     * @return array{posted: float, estimate: float, total: float}
     */
    public static function cost(Period $period): array
    {
        $slips = PaySlip::withoutGlobalScopes()->where('period_id', $period->id);
        $posted = (float) (clone $slips)->sum(DB::raw('base_pay + overtime + bonus'));
        $estimate = ! $period->paysSalary() ? 0.0 : (float) Employee::withoutGlobalScopes()->where('company_id', $period->company_id)
            ->whereNotIn('contact_id', (clone $slips)->select('contact_id'))
            ->whereHas('contact', fn ($q) => $q->where('active', true))->sum('base_pay');

        return ['posted' => $posted, 'estimate' => $estimate, 'total' => $posted + $estimate];
    }

    private static function openDeductions(iterable $contactIds, string $upTo)
    {
        return Deduction::withoutGlobalScopes()->open()->whereIn('contact_id', collect($contactIds))->where('date', '<=', $upTo);
    }
}
