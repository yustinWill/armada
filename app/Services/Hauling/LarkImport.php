<?php

namespace App\Services\Hauling;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Place;
use App\Models\Hauling\Rate;
use App\Models\Hauling\Route;
use App\Models\Hauling\Setting;
use App\Models\Hauling\TankCheck;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Hauling\Wage;
use App\Models\ImportRef;
use App\Models\User;
use App\Services\Numbers;
use App\Support\BusinessTime;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The Lark Hauling history (user, 2026-11-03): one JSON per half-month base, from docs/golive/lark_hauling_extract.js;
 * the field-by-field mapping is docs/golive/LARK_HAULING.md. check() reads every file and lists what is wrong without
 * writing; apply() writes a checked set with no errors, in one transaction.
 *
 * Each trip takes its km, standard litres and wage from its own base's masters, as Lark's formulas do, so armada's
 * Pendapatan per base equals Lark's Report Houling to the rupiah. Masters are written from the newest base.
 */
class LarkImport
{
    public const SOURCE = 'lark';

    public const OWN = 'TUNAS ABADI'; // Master Mobil "Nama Costumer" of the group's own trucks; any other name is a partner

    public const T_TRIPS = 'Perhitungan Houling (Harian)';

    public const T_FUEL = 'Solar';

    public const MIN_KG = 10000; // a load lighter than this is most likely a typo (two Sept rows hold the DO number)

    public function __construct(private Company $company, private Contact $customer, private User $user, private string $start) {}

    /**
     * @param  array<string, array>  $files  name => decoded extract
     * @return array{bases: list<array>, problems: list<array{0: string, 1: string, 2: string, 3: string}>, errors: int}
     */
    public function check(array $files): array
    {
        $problems = [];
        $bases = [];
        foreach ($files as $name => $data) {
            if (! is_array($data) || ! isset($data['token'], $data['trips'], $data['fuel'], $data['routes'], $data['wages'])) {
                $problems[] = [$name, '–', 'error', 'Bukan hasil docs/golive/lark_hauling_extract.js (versi dengan master).'];

                continue;
            }
            $bases[] = $this->checkBase($data, $problems);
        }
        usort($bases, fn ($a, $b) => strcmp($a['from'] ?? '', $b['from'] ?? '')); // oldest first: the newest base's masters win
        $tokens = array_count_values(array_column($bases, 'token'));
        foreach (array_keys(array_filter($tokens, fn ($n) => $n > 1)) as $token) {
            $problems[] = [$token, '–', 'error', 'Base yang sama diberikan dua kali.'];
        }

        return ['bases' => $bases, 'problems' => $problems, 'errors' => count(array_filter($problems, fn ($p) => $p[2] === 'error'))];
    }

    private function checkBase(array $d, array &$problems): array
    {
        $base = $d['base'] ?? $d['token'];
        $say = function (string $where, string $level, string $message) use ($base, &$problems) {
            $problems[] = [$base, $where, $level, $message];
        };

        // One truck, one code: Lark's trip picker and Master Mobil can spell it differently ("HRN 12" / "HRN12"), so codes
        // are matched without spaces or case, and spelled as armada already has it, else as the trips do.
        $norm = fn ($code) => mb_strtoupper(preg_replace('/\s+/', '', (string) $code));
        $have = Truck::pluck('code')->keyBy($norm);
        $canon = collect($d['trips'])->pluck('truck')->concat(collect($d['trucks'] ?? [])->pluck('code'))->filter()
            ->groupBy($norm)->map(fn ($spellings, $key) => $have[$key] ?? $spellings->countBy()->sortDesc()->keys()->first());
        $spell = fn ($code) => $code === null ? null : ($canon[$norm($code)] ?? $code);
        foreach ($d['trucks'] ?? [] as $t) {
            if ($t['code'] !== $spell($t['code'])) {
                $say("truk {$t['code']}", 'cek', "Master Mobil menulis \"{$t['code']}\", ritase \"{$spell($t['code'])}\": dianggap satu truk.");
            }
        }
        $d['trucks'] = array_map(fn ($t) => ['code' => $spell($t['code'])] + $t, $d['trucks'] ?? []);
        $d['trips'] = array_map(fn ($t) => ['truck' => $spell($t['truck'])] + $t, $d['trips']);
        $d['wages'] = array_map(fn ($w) => ['truck' => $spell($w['truck'])] + $w, $d['wages']);
        $pits = collect($d['pits'] ?? [])->keyBy('code');
        $ports = collect($d['ports'] ?? [])->keyBy('code');
        $liters = collect($d['liters'] ?? [])->pluck('liters', 'route');
        $routes = collect($d['routes'])->keyBy('code');
        $wages = collect($d['wages'])->mapWithKeys(fn ($w) => ["{$w['route']}|{$w['truck']}" => $w['amount']]);
        $trucks = collect($d['trucks'] ?? [])->keyBy('code');
        $drivers = collect($d['drivers'] ?? [])->keyBy('code');
        $prices = collect($d['prices'] ?? [])->pluck('price', 'place');
        $known = fn (string $model, string $code) => $model::withoutGlobalScopes()->where('code', $code)
            ->when($model !== Contact::class, fn ($q) => $q->where('company_id', $this->company->id))->exists();

        foreach ($routes as $code => $r) {
            if (! $pits->has($r['pit']) || ! $ports->has($r['port'])) {
                $say("rute {$code}", 'error', "Tambang {$r['pit']} atau pelabuhan {$r['port']} tidak ada di Master Tambang/Pelabuhan.");
            }
            if (! $r['km'] || ! $liters->has($code)) {
                $say("rute {$code}", 'error', 'Jarak (Master Ritase) atau liter (Master Liter) kosong.');
            }
        }
        foreach ($trucks as $code => $t) {
            if ($t['owner'] !== self::OWN && ! Contact::where('is_partner', true)->where('name', $t['owner'])->exists()) {
                $say("truk {$code}", 'error', "Pemilik \"{$t['owner']}\" belum ada di armada: buat dulu sebagai Mitra truk dengan nama itu.");
            }
            $have = Truck::with('partner')->where('code', $code)->first();
            if ($have && mb_strtoupper($have->partner->name ?? self::OWN) !== mb_strtoupper((string) $t['owner'])) {
                $say("truk {$code}", 'cek', 'Di armada milik "'.($have->partner->name ?? 'sendiri')."\", di Lark \"{$t['owner']}\"; armada dipakai.");
            }
        }
        foreach ($drivers as $code => $dr) {
            $have = Contact::where('code', $code)->first();
            if ($have && mb_strtoupper($have->name) !== mb_strtoupper((string) $dr['name'])) {
                $say("sopir {$code}", 'cek', "Di armada bernama \"{$have->name}\", di Lark \"{$dr['name']}\"; nama armada dipakai.");
            }
        }

        $byDo = collect($d['trips'])->groupBy('do');
        $trips = [];
        $done = 0;
        foreach ($d['trips'] as $t) {
            $where = 'DO '.($t['do'] ?? '?');
            if (ImportRef::has(self::SOURCE, $d['token'], self::T_TRIPS, $t['id'])) {
                $done++;

                continue;
            }
            $missing = array_keys(array_filter(['NO DO' => $t['do'], 'tanggal' => $t['date'], 'rute' => $t['route'], 'truk' => $t['truck'], 'sopir' => $t['driver'], 'tonase' => $t['kg'], 'tarif' => $t['rate']], fn ($v) => $v === null || $v === ''));
            if ($missing) {
                $say($where, 'error', 'Kosong: '.implode(', ', $missing).'.');

                continue;
            }
            $route = $routes[$t['route']] ?? null;
            $wage = $wages["{$t['route']}|{$t['truck']}"] ?? null;
            $errors = array_filter([
                $route ? null : "Rute {$t['route']} tidak ada di Master Ritase.",
                $trucks->has($t['truck']) || $known(Truck::class, $t['truck']) ? null : "Truk {$t['truck']} tidak ada di Master Mobil.",
                $drivers->has($t['driver']) || $known(Contact::class, $t['driver']) ? null : "Sopir {$t['driver']} tidak ada di Master Driver.",
                $wage !== null ? null : "Upah {$t['truck']} di rute {$t['route']} tidak ada di Master Upah.",
                $t['date'] < $this->start ? null : "Tanggal {$t['date']} tidak sebelum tanggal mulai {$this->start}.",
            ]);
            foreach ($errors as $e) {
                $say($where, 'error', $e);
            }
            if ($t['kg'] < self::MIN_KG) {
                $say($where, 'cek', "Tonase hanya {$t['kg']} kg.");
            }
            if ($byDo[$t['do']]->count() > 1) {
                $say($where, 'cek', "NO DO dipakai {$byDo[$t['do']]->count()} ritase ({$t['truck']}, {$t['date']}).");
            }
            if (! $errors) {
                $km = (float) $route['km'];
                $trips[] = $t + ['km' => $km, 'standard' => (float) $liters[$t['route']], 'wage' => (float) $wage,
                    'income' => round($km * $t['rate'] * $t['kg'] / 1000, 2), 'fuel' => []];
            }
        }

        // each fuel row onto the one trip with its DO; a DO on two trips can't tell which, so its fuel is left out
        $index = collect($trips)->keys()->groupBy(fn ($i) => $trips[$i]['do']);
        $fuelDone = 0;
        foreach ($d['fuel'] as $f) {
            $where = 'Solar DO '.($f['do'] ?? '?');
            if (ImportRef::has(self::SOURCE, $d['token'], self::T_FUEL, $f['id'])) {
                $fuelDone++;

                continue;
            }
            $kind = ['PELABUHAN' => 'port', 'WSTA' => 'wsta'][$f['place']] ?? null;
            if (! $kind || ! $prices->has($f['place'])) {
                $say($where, 'error', "Tempat \"{$f['place']}\" bukan PELABUHAN/WSTA atau tidak punya harga di Master Harga Liter.");

                continue;
            }
            $all = $byDo[$f['do']] ?? collect();
            if ($all->count() !== 1 || ! isset($index[$f['do']])) {
                $say($where, 'cek', $all->count() > 1 ? "NO DO ini dipakai {$all->count()} ritase; solarnya ({$f['liters']} L) tidak dipasang." : "Tidak ada ritase dengan NO DO ini; solarnya ({$f['liters']} L) tidak dipasang.");

                continue;
            }
            $trips[$index[$f['do']][0]]['fuel'][] = $f + ['kind' => $kind, 'price' => (float) $prices[$f['place']]];
        }
        foreach ($trips as $t) {
            if (! $t['fuel'] && $byDo[$t['do']]->count() === 1) {
                $say('DO '.$t['do'], 'cek', 'Ritase tanpa baris Solar.');
            }
        }

        $dates = array_column($trips, 'date');

        return [
            'name' => $base, 'token' => $d['token'], 'from' => $dates ? min($dates) : null, 'to' => $dates ? max($dates) : null,
            'pits' => $pits, 'ports' => $ports, 'routes' => $routes, 'liters' => $liters, 'wages' => collect($d['wages']),
            'trucks' => $trucks, 'drivers' => $drivers, 'trips' => $trips, 'done' => $done + $fuelDone,
        ];
    }

    /** Per base: rit, ton, Pendapatan, upah and solar; with $detail, Pendapatan per truk × rute (Lark's Report Houling). */
    public static function totals(array $base, bool $detail = false): array
    {
        $t = collect($base['trips']);
        $fuel = $t->flatMap(fn ($r) => $r['fuel']);

        return [
            'trips' => $t->count(), 'tonnes' => $t->sum('kg') / 1000, 'income' => round($t->sum('income'), 2), 'wages' => $t->sum('wage'),
            'liters' => $fuel->sum('liters'), 'fuel' => round($fuel->sum(fn ($f) => $f['liters'] * $f['price']), 2),
        ] + ($detail ? ['cells' => $t->groupBy(fn ($r) => "{$r['truck']}|{$r['route']}")->map(fn ($g) => round($g->sum('income'), 2))->sortKeys()->all()] : []);
    }

    /** Write a checked set (no errors): masters, trips, fuel claims, then a 0 L tank check per truck on the start date. */
    public function apply(array $checked): array
    {
        throw_if($checked['errors'] > 0, \LogicException::class, 'Masih ada error; jalankan check() dan perbaiki dulu.');

        return DB::transaction(function () use ($checked) {
            $n = ['trips' => 0, 'claims' => 0, 'checks' => 0];
            foreach ($checked['bases'] as $b) {
                $this->masters($b);
                $this->rates($b);
            }
            $setting = Setting::for($this->company->id);
            foreach ($checked['bases'] as $b) {
                $made = [];
                foreach ($b['trips'] as $t) {
                    $made[] = [$t, $this->trip($b, $t, $setting)];
                    $n['trips']++;
                }
                $n['claims'] += $this->claims($b, $made);
            }
            foreach (Truck::where('active', true)->get() as $truck) {
                if (! TankCheck::where('truck_id', $truck->id)->whereDate('date', $this->start)->exists()) {
                    TankCheck::create(['company_id' => $this->company->id, 'truck_id' => $truck->id, 'date' => $this->start, 'liters' => 0,
                        'note' => 'Mulai dari nol saat go-live; riwayat solar sebelumnya dari Lark', 'created_by' => $this->user->id]);
                    $n['checks']++;
                }
            }

            return $n;
        });
    }

    /** Lark's Upah Angkut as the customer's contract from the day it took effect: a new surat tugas needs one. */
    private function rates(array $b): void
    {
        $last = null;
        foreach (collect($b['trips'])->sortBy('date') as $t) {
            if ($t['rate'] !== $last) {
                Rate::firstOrCreate(['customer_id' => $this->customer->id, 'valid_from' => $t['date']], ['company_id' => $this->company->id, 'rate_ton_km' => $t['rate']]);
                $last = $t['rate'];
            }
        }
    }

    private function masters(array $b): void
    {
        $ref = fn (string $table, array $row, $model) => ImportRef::remember(self::SOURCE, $b['token'], $table, $row['id'], $model);
        $places = [];
        foreach (['pit' => [$b['pits'], 'Master Tambang'], 'port' => [$b['ports'], 'Master Pelabuhan']] as $kind => [$rows, $table]) {
            foreach ($rows as $code => $row) {
                $place = Place::updateOrCreate(['company_id' => $this->company->id, 'code' => $code], ['name' => $row['name'] ?: $code, 'kind' => $kind]);
                $ref($table, $row, $place);
                $places[$code] = $place->id;
            }
        }
        $trucks = [];
        foreach ($b['trucks'] as $code => $row) {
            $partner = $row['owner'] === self::OWN ? null : Contact::where('is_partner', true)->where('name', $row['owner'])->value('id');
            $truck = Truck::firstOrCreate(['company_id' => $this->company->id, 'code' => $code], ['partner_id' => $partner]);
            $ref('Master Mobil', $row, $truck);
            $trucks[$code] = $truck;
        }
        foreach ($b['drivers'] as $code => $row) {
            $driver = Contact::firstOrCreate(['code' => $code], ['name' => $row['name'] ?: $code, 'phone' => $row['phone']]);
            $driver->update(['is_driver' => true]);
            $ref('Master Driver', $row, $driver);
        }
        foreach ($b['routes'] as $code => $row) {
            $amounts = $b['wages']->where('route', $code)->pluck('amount');
            $route = Route::updateOrCreate(['company_id' => $this->company->id, 'code' => $code], [
                'origin_id' => $places[$row['pit']], 'destination_id' => $places[$row['port']], 'km' => $row['km'],
                'standard_liters' => $b['liters'][$code], 'default_wage' => $amounts->countBy()->sortDesc()->keys()->first() ?? 0, // the most common wage
            ]);
            $ref('Master Ritase', $row, $route);
            foreach ($b['wages']->where('route', $code) as $w) {
                $truck = $trucks[$w['truck']] ?? Truck::where('code', $w['truck'])->first();
                if ($truck) {
                    $ref('Master Upah', $w, Wage::updateOrCreate(['route_id' => $route->id, 'truck_id' => $truck->id], ['amount' => $w['amount']]));
                }
            }
        }
    }

    private function trip(array $b, array $t, Setting $setting): Trip
    {
        $at = fn (string $time) => BusinessTime::at("{$t['date']} {$time}"); // on its own day, so the Dasbor feed reads it as history
        $trip = Trip::create([
            'company_id' => $this->company->id, 'number' => Numbers::next(Trip::class, $this->company->id, 'ST', $t['date']),
            'date' => $t['date'], 'truck_id' => Truck::where('code', $t['truck'])->value('id'), 'driver_id' => Contact::where('code', $t['driver'])->value('id'),
            'route_id' => Route::where('code', $t['route'])->value('id'), 'customer_id' => $this->customer->id, 'do_number' => $t['do'],
            'status' => 'done', 'source' => self::SOURCE,
            'km' => $t['km'], 'standard_liters' => $t['standard'], 'wage' => $t['wage'], 'advance' => round($t['wage'] * $setting->advance_pct, 2),
            'rate_ton_km' => $t['rate'], 'weight_basis' => 'destination', 'shrink_tolerance_pct' => 0,
            'pit_kg' => $t['kg'], 'destination_kg' => $t['kg'], // Lark keeps one weight
        ]);
        $trip->forceFill(['created_at' => $at('06:00'), 'updated_at' => $at('06:00')])->saveQuietly();
        ImportRef::remember(self::SOURCE, $b['token'], self::T_TRIPS, $t['id'], $trip);

        return $trip;
    }

    /** One approved claim per truck, driver and day, as the Kepala would have recorded it; returns how many. */
    private function claims(array $b, array $made): int
    {
        $groups = collect($made)->filter(fn ($m) => $m[0]['fuel'])->groupBy(fn ($m) => "{$m[0]['date']}|{$m[1]->truck_id}|{$m[1]->driver_id}");
        foreach ($groups as $group) {
            [$first, $trip] = $group->first();
            $fuel = $group->flatMap(fn ($m) => $m[0]['fuel']);
            $part = fn (string $kind) => $fuel->where('kind', $kind);
            $evening = BusinessTime::at("{$first['date']} 18:00");
            $claim = FuelClaim::create([
                'company_id' => $this->company->id, 'number' => Numbers::next(FuelClaim::class, $this->company->id, 'KL', $first['date']),
                'date' => $first['date'], 'truck_id' => $trip->truck_id, 'driver_id' => $trip->driver_id,
                'port_liters' => $part('port')->sum('liters'), 'wsta_liters' => $part('wsta')->sum('liters'),
                'port_price' => $part('port')->first()['price'] ?? 0, 'wsta_price' => $part('wsta')->first()['price'] ?? 0,
                'status' => 'approved', 'note' => "Impor Lark: {$b['name']}", 'created_by' => $this->user->id, 'decided_by' => $this->user->id,
            ]);
            $claim->syncTrips($group->map(fn ($m) => $m[1]->id)->all());
            $claim->forceFill(['created_at' => $evening, 'updated_at' => $evening, 'decided_at' => $evening])->saveQuietly();
            foreach ($fuel as $f) {
                ImportRef::remember(self::SOURCE, $b['token'], self::T_FUEL, $f['id'], $claim);
            }
        }

        return $groups->count();
    }

    /** Pendapatan per truk × rute of what is now in armada for one base, to set beside Lark's Report Houling. */
    public static function inArmada(string $token): Collection
    {
        $ids = ImportRef::where(['source' => self::SOURCE, 'base' => $token, 'table' => self::T_TRIPS, 'model_type' => (new Trip)->getMorphClass()])->pluck('model_id');

        return Trip::withoutGlobalScopes()->with('truck', 'route')->whereIn('id', $ids)->get()
            ->groupBy(fn (Trip $t) => "{$t->truck->code}|{$t->route->code}")->map(fn ($g) => round($g->sum('income'), 2))->sortKeys();
    }
}
