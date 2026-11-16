<?php

namespace App\Services\Hauling;

use App\Models\ChangeLog;
use App\Models\Company;
use App\Models\Hauling;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\TankCheck;
use App\Models\Hauling\Trip;
use App\Support\BusinessTime;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * The Dasbor's "Aktivitas terbaru" and its full page (user, 2026-11-03/16): the latest things people did, who and when,
 * each opening its document: Berangkat, Tiba and cancelled trips, claims entered and decided, tank checks, and from
 * Riwayat Perubahan every later edit or delete of a Hauling record and each change of the tanggal penguncian.
 * Paged by time ($before: older than that instant), so the sources merge without page numbers.
 * ponytail: rows saved in the same second as a page's last row are skipped by the next page; page on (time, id) if that shows up.
 */
class Activity
{
    public const KINDS = ['berangkat', 'tiba', 'batal', 'klaim', 'setuju', 'potong', 'cek', 'ubah', 'hapus', 'kunci'];

    /** The Hauling records an edit or delete of shows (their Riwayat rows). */
    private const EDITED = [
        Trip::class, FuelClaim::class, Hauling\Expense::class, Hauling\Invoice::class, Hauling\InvoicePayment::class,
        Hauling\Place::class, Hauling\Rate::class, Hauling\Route::class, Hauling\Setting::class, Hauling\Settlement::class,
        Hauling\Slip::class, TankCheck::class, Hauling\Truck::class, Hauling\Wage::class,
    ];

    /** An edit's fields as the pages call them; money fields show as Rp. Others read as their column name. */
    private const FIELDS = [
        'date' => 'Tanggal', 'pit_kg' => 'Netto tambang (kg)', 'destination_kg' => 'Netto tujuan (kg)', 'billed_kg' => 'Berat ditagih (kg)',
        'port_liters' => 'Solar pelabuhan (L)', 'wsta_liters' => 'Solar WSTA (L)', 'standard_liters' => 'Standar solar (L)', 'liters' => 'Isi tangki (L)',
        'do_number' => 'No. DO', 'note' => 'Catatan', 'plate' => 'Plat', 'active' => 'Aktif', 'km' => 'Jarak (km)', 'code' => 'Kode', 'name' => 'Nama',
        'number' => 'Nomor', 'status' => 'Status', 'kind' => 'Jenis', 'due_on' => 'Jatuh tempo', 'valid_from' => 'Berlaku mulai',
    ];

    private const MONEY = [
        'wage' => 'Upah', 'advance' => 'Uang jalan', 'income' => 'Pendapatan', 'amount' => 'Jumlah', 'default_wage' => 'Upah standar',
        'rate_ton_km' => 'Tarif per ton-km', 'leasing_left' => 'Sisa leasing', 'leasing_per_period' => 'Leasing per periode',
        'dp_left' => 'Sisa DP', 'dp_per_period' => 'DP per periode', 'fuel_price_port' => 'Harga solar pelabuhan', 'fuel_price_wsta' => 'Harga solar WSTA',
        'port_price' => 'Harga solar pelabuhan', 'net' => 'Bersih', 'profit' => 'Laba',
    ];

    public static function latest(int $n = 10, ?Carbon $before = null, ?string $kind = null): Collection
    {
        // doc = the document's number (or truck), detail = the truck, driver, numbers
        // `at` is UTC ISO: the browser shows the time and day in the viewer's zone
        $item = fn (string $kind, ?Carbon $at, string $doc, string $detail, ?string $who, ?string $href) => compact('kind', 'doc', 'detail', 'who', 'href', 'at');
        $trip = fn (Trip $t) => route('hauling.trips.show', ['trip' => $t->id]);
        $claim = fn (FuelClaim $c) => route('hauling.fuel-claims.show', ['claim' => $c->id]);
        $t = fn ($v) => number_format($v / 1000, 1, ',', '.');
        $l = fn ($v) => number_format($v, 0, ',', '.').' L';
        $route = fn (Trip $r) => "{$r->route->origin->name} → {$r->route->destination->name}";
        $want = fn (string ...$kinds) => ! $kind || in_array($kind, $kinds, true);
        $older = fn ($query, string $column) => $query->when($before, fn ($q) => $q->where($column, '<', $before))->latest($column)->limit($n);

        return collect()
            // each detail names what its numbers are, so a row reads on its own
            ->concat($want('berangkat') ? $older(Trip::with('truck', 'driver', 'departer', 'route.origin', 'route.destination'), 'created_at')->get()
                ->map(fn (Trip $r) => $item('berangkat', $r->created_at, $r->number, "Truk {$r->truck->code} · sopir {$r->driver->name} · {$route($r)}", $r->departer?->name, $trip($r))) : [])
            ->concat($want('tiba') ? $older(Trip::with('truck', 'arriver')->whereNotNull('arrived_at'), 'arrived_at')->get()
                ->map(fn (Trip $r) => $item('tiba', $r->arrived_at, $r->number, "Truk {$r->truck->code} · netto tujuan {$t($r->destination_kg)} t"
                    .($r->shrinkPct() !== null ? ' · susut '.number_format($r->shrinkPct() * 100, 1, ',', '.').'%' : '').($r->port_liters ? " · solar pelabuhan {$l($r->port_liters)}" : ''), $r->arriver?->name, $trip($r))) : [])
            ->concat($want('batal') ? $older(Trip::with('truck', 'driver')->where('status', 'cancelled'), 'updated_at')->get()
                ->map(fn (Trip $r) => $item('batal', $r->updated_at, $r->number, "Truk {$r->truck->code} · sopir {$r->driver->name} · uang jalan dikembalikan", null, $trip($r))) : [])
            ->concat($want('klaim') ? $older(FuelClaim::with('truck', 'creator'), 'created_at')->get()
                ->map(fn (FuelClaim $c) => $item('klaim', $c->created_at, $c->number, "Truk {$c->truck->code} · diklaim {$l($c->liters())}, standar {$l($c->standard_liters)} (".sprintf('%+.0f%%', $c->variance() * 100).')', $c->creator?->name, $claim($c))) : [])
            ->concat($want('setuju', 'potong') ? $older(FuelClaim::with('truck', 'decider', 'deduction')->whereNotNull('decided_at')
                ->when($kind, fn ($q) => $kind === 'potong' ? $q->where('status', 'deducted') : $q->where('status', '!=', 'deducted')), 'decided_at')->get()
                ->map(fn (FuelClaim $c) => $item($c->status === 'deducted' ? 'potong' : 'setuju', $c->decided_at, $c->number, "Truk {$c->truck->code} · "
                    .($c->status === 'deducted' ? 'kelebihan Rp '.number_format($c->deduction?->amount ?? 0, 0, ',', '.').' dipotong dari slip sopir' : 'disetujui seluruhnya, '.sprintf('%+.0f%%', $c->variance() * 100).' dari standar'),
                    $c->decider?->name, $claim($c))) : [])
            ->concat($want('cek') ? $older(TankCheck::with('truck', 'creator'), 'created_at')->get()
                ->map(fn (TankCheck $c) => $item('cek', $c->created_at, "Truk {$c->truck->code}", "isi tangki terbaca {$l($c->liters)} · {$c->note}", $c->creator?->name,
                    route('hauling.trucks.show', ['truck' => $c->truck_id]).'#solar')) : [])
            ->concat($want('ubah', 'hapus', 'kunci') ? $older(self::edits($kind), 'created_at')->get()->map(fn (ChangeLog $c) => $item(...self::edit($c))) : [])
            ->filter(fn ($e) => $e['at'])->sortByDesc('at')->take($n)->values()
            ->map(fn ($e) => ['at' => BusinessTime::iso($e['at'])] + $e);
    }

    /**
     * Edits and deletes of Hauling records, and the lock date's changes. A trip's arrival or cancel and a claim's decision
     * are rows of their own above, so their Riwayat rows are left out here.
     */
    private static function edits(?string $kind)
    {
        $company = app(Company::CURRENT)->id;
        $records = fn ($q) => $q->whereIn('subject_type', self::EDITED)->whereIn('action', match ($kind) {
            'ubah' => ['updated'], 'hapus' => ['deleted'], default => ['updated', 'deleted']
        })
            ->where(fn ($q) => $q->whereNotIn('subject_type', [Trip::class, FuelClaim::class])->orWhere('action', 'deleted')
                ->orWhere(fn ($q) => $q->whereNull('changes->arrived_at')->whereNull('changes->status')->whereNull('changes->decided_at')));
        $lock = fn ($q) => $q->where('subject_type', Company::class)->where('subject_id', $company)->whereNotNull('changes->locked_until');

        return ChangeLog::with('user')->where('company_id', $company)
            ->where(fn ($q) => match ($kind) {
                'kunci' => $lock($q), 'ubah', 'hapus' => $records($q), default => $q->where($records)->orWhere($lock)
            });
    }

    /** @return array{0: string, 1: Carbon, 2: string, 3: string, 4: ?string, 5: ?string} kind, at, doc, detail, who, href */
    private static function edit(ChangeLog $c): array
    {
        $changes = $c->getAttribute('changes') ?? [];
        if ($c->subject_type === Company::class) {
            [$from, $to] = $changes['locked_until'];
            $date = fn ($d) => Carbon::parse($d)->translatedFormat('j M Y');

            return ['kunci', $c->created_at, 'Tanggal penguncian', $to ? "dikunci sampai {$date($to)}".($from ? " (sebelumnya {$date($from)})" : '') : "penguncian dibuka (sebelumnya {$date($from)})",
                $c->user?->name, route('shared.periods.index')];
        }
        $type = ChangeLog::TYPES[str_replace('App\\Models\\', '', $c->subject_type)];
        if ($c->action === 'deleted') {
            // a payment has no number of its own: name its tagihan
            $doc = $c->label ?? ($c->subject_type === Hauling\InvoicePayment::class ? Hauling\Invoice::withoutGlobalScopes()->find($changes['invoice_id'] ?? 0)?->number : null) ?? $type;

            return ['hapus', $c->created_at, $doc, "{$type} dihapus".(isset($changes['amount']) ? ' · '.self::value('amount', $changes['amount']) : ''), $c->user?->name, null];
        }
        $shown = collect($changes)->reject(fn ($v, $k) => str_ends_with($k, '_id') || in_array($k, ['source', 'arrived_at', 'decided_at'], true))
            ->map(fn ($v, $k) => (self::MONEY[$k] ?? self::FIELDS[$k] ?? str_replace('_', ' ', $k)).': '.self::value($k, $v[0]).' → '.self::value($k, $v[1]));
        $href = match ($c->subject_type) {
            Trip::class => route('hauling.trips.show', ['trip' => $c->subject_id]),
            FuelClaim::class => route('hauling.fuel-claims.show', ['claim' => $c->subject_id]),
            Hauling\Truck::class => route('hauling.trucks.show', ['truck' => $c->subject_id]),
            Hauling\Slip::class => route('hauling.slips.show', ['slip' => $c->subject_id]),
            Hauling\Settlement::class => route('hauling.settlements.show', ['settlement' => $c->subject_id]),
            Hauling\Invoice::class => route('hauling.invoices.show', ['invoice' => $c->subject_id]),
            default => null,
        };

        return ['ubah', $c->created_at, $c->label ?? $type, $type.' · '.($shown->take(3)->join(' · ') ?: 'diubah').($shown->count() > 3 ? ' · +'.($shown->count() - 3).' lainnya' : ''), $c->user?->name, $href];
    }

    private static function value(string $key, $v): string
    {
        return match (true) {
            $v === null || $v === '' => '–',
            is_bool($v) || $key === 'active' => $v ? 'ya' : 'tidak',
            is_string($v) && preg_match('/^\d{4}-\d{2}-\d{2}/', $v) => Carbon::parse($v)->translatedFormat('j M Y'),
            is_numeric($v) => (isset(self::MONEY[$key]) ? 'Rp ' : '').rtrim(rtrim(number_format((float) $v, 2, ',', '.'), '0'), ','),
            default => (string) $v,
        };
    }
}
