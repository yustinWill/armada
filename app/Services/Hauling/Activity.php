<?php

namespace App\Services\Hauling;

use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\TankCheck;
use App\Models\Hauling\Trip;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * The Dasbor's "Aktivitas terbaru" (user, 2026-11-03): the latest things people did, who and when, each opening its
 * document: Berangkat, Tiba and cancelled trips, claims entered and decided, tank checks.
 */
class Activity
{
    public static function latest(int $n = 10): Collection
    {
        // doc = the document's number (or truck), detail = the truck, driver, numbers
        $item = fn (string $kind, ?Carbon $at, string $doc, string $detail, ?string $who, string $href) => compact('kind', 'doc', 'detail', 'who', 'href') + [
            'at' => $at, 'time' => $at?->format('H:i'), 'ago' => $at?->diffForHumans(),
            'when' => $at?->isToday() ? $at->format('H:i') : $at?->translatedFormat('j M H:i'), // the slim feed's one time column
            'day' => match (true) {
                ! $at => '', $at->isToday() => 'Hari ini', $at->isYesterday() => 'Kemarin', default => $at->translatedFormat('l, j M')
            },
        ];
        $trip = fn (Trip $t) => route('hauling.trips.show', ['trip' => $t->id]);
        $claim = fn (FuelClaim $c) => route('hauling.fuel-claims.show', ['claim' => $c->id]);
        $t = fn ($v) => number_format($v / 1000, 1, ',', '.');

        return collect()
            ->concat(Trip::with('truck', 'driver', 'departer')->latest('created_at')->limit($n)->get()
                ->map(fn (Trip $r) => $item('berangkat', $r->created_at, $r->number, "{$r->truck->code} · {$r->driver->name}", $r->departer?->name, $trip($r))))
            ->concat(Trip::with('truck', 'arriver')->whereNotNull('arrived_at')->latest('arrived_at')->limit($n)->get()
                ->map(fn (Trip $r) => $item('tiba', $r->arrived_at, $r->number, "{$r->truck->code} · {$t($r->destination_kg)} t".($r->port_liters ? ' · solar '.number_format($r->port_liters, 0, ',', '.').' L' : ''), $r->arriver?->name, $trip($r))))
            ->concat(Trip::with('truck')->where('status', 'cancelled')->latest('updated_at')->limit($n)->get()
                ->map(fn (Trip $r) => $item('batal', $r->updated_at, $r->number, $r->truck->code, null, $trip($r))))
            ->concat(FuelClaim::with('truck', 'creator')->latest('created_at')->limit($n)->get()
                ->map(fn (FuelClaim $c) => $item('klaim', $c->created_at, $c->number, "{$c->truck->code} · ".number_format($c->liters(), 0, ',', '.').' L · '.sprintf('%+.0f%%', $c->variance() * 100).' dari standar', $c->creator?->name, $claim($c))))
            ->concat(FuelClaim::with('truck', 'decider')->whereNotNull('decided_at')->latest('decided_at')->limit($n)->get()
                ->map(fn (FuelClaim $c) => $item($c->status === 'deducted' ? 'potong' : 'setuju', $c->decided_at,
                    $c->number, $c->truck->code, $c->decider?->name, $claim($c))))
            ->concat(TankCheck::with('truck', 'creator')->latest('created_at')->limit($n)->get()
                ->map(fn (TankCheck $c) => $item('cek', $c->created_at, "Truk {$c->truck->code}", 'di tangki '.number_format($c->liters, 0, ',', '.').' L · '.$c->note, $c->creator?->name,
                    route('hauling.trucks.show', ['truck' => $c->truck_id]).'#solar')))
            ->filter(fn ($e) => $e['at'])->sortByDesc('at')->take($n)->values()
            ->map(fn ($e) => collect($e)->except('at')->all());
    }
}
