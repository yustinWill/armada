<?php

namespace App\Services\Workshop;

use App\Models\Contact;
use App\Models\Workshop\LineMechanic;
use App\Models\Workshop\WorkOrder;
use App\Support\BusinessTime;

/**
 * What each mechanic is doing now, for the Bengkel Dasbor (like Hauling's TruckStatus): working on an unfinished work
 * order (the oldest one, if on several), or ready, flagged when IDLE_DAYS or more have passed since their last finished job.
 * An inactive mechanic shows only while still on a job.
 */
class MechanicStatus
{
    public const IDLE_DAYS = 3;

    public static function all(int $companyId): array
    {
        $open = WorkOrder::open()->with('vehicle', 'mechanics')->orderBy('in_at')->get();
        $last = LineMechanic::query()
            ->join('workshop_work_order_lines as l', 'l.id', '=', 'workshop_line_mechanics.line_id')
            ->join('workshop_work_orders as w', 'w.id', '=', 'l.work_order_id')
            ->where('w.company_id', $companyId)->whereNotNull('w.date')
            ->groupBy('workshop_line_mechanics.contact_id')->selectRaw('workshop_line_mechanics.contact_id, MAX(w.date) last')
            ->toBase()->pluck('last', 'contact_id');
        $period = ($p = Commissions::defaultPeriod($companyId)) ? Commissions::forPeriod($p) : collect();

        return Contact::mechanicsOf($companyId, $open->flatMap(fn (WorkOrder $wo) => $wo->mechanics->pluck('id')))->orderBy('code')->get()->map(function (Contact $m) use ($open, $last, $period) {
            $jobs = $open->filter(fn (WorkOrder $wo) => $wo->mechanics->contains($m))->values();
            if (! $m->active && $jobs->isEmpty()) {
                return null; // left the workshop
            }
            $wo = $jobs->first();
            $idle = isset($last[$m->id]) ? (int) BusinessTime::today()->diffInDays($last[$m->id], true) : null;
            $with = $wo?->mechanics->reject(fn ($x) => $x->is($m))->pluck('name');

            return [
                'id' => $m->id, 'code' => $m->code, 'name' => $m->name,
                'status' => $wo ? 'working' : 'idle',
                'detail' => $wo
                    ? "{$wo->number} · {$wo->vehicle->code}".($wo->complaint ? " · {$wo->complaint}" : '').($with->isNotEmpty() ? ' · bersama '.$with->implode(', ') : '')
                        .($jobs->count() > 1 ? ' · +'.($jobs->count() - 1).' kendaraan lain' : '')
                    : ($idle === null ? 'Belum ada pekerjaan selesai' : ($idle === 0 ? 'Pekerjaan terakhir selesai hari ini' : "Pekerjaan terakhir {$idle} hari lalu")),
                'since' => BusinessTime::iso($wo?->in_at), 'workOrderId' => $wo?->id,
                'idleLong' => ! $wo && $idle !== null && $idle >= self::IDLE_DAYS,
                'jobs' => $period[$m->id]['service_lines'] ?? 0, 'occupancy' => $period[$m->id]['occupancy'] ?? 0, 'share' => $period[$m->id]['share'] ?? 0,
            ];
        })->filter()->values()->all();
    }
}
