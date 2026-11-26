<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Place;
use App\Models\Hauling\Rate;
use App\Models\Hauling\Route;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Hauling\Wage;
use App\Models\Period;
use App\Models\User;
use App\Services\Numbers;
use App\Support\BusinessTime;
use Illuminate\Database\Seeder;

/**
 * Hauling from the Lark sample. The sheet keeps only its last 70 trips as rows but totals for all 432 per truck,
 * so the other trips are rebuilt from each truck's totals: trip count, tonnes and fuel match the sheet per truck;
 * income is close (each rebuilt trip takes the route nearest the truck's average distance).
 * Things the sheet doesn't have are invented as in the static mock (mock/hauling/local.js): customer per route,
 * pit weights, plates, the expenses. HaulingCloseSeeder closes September after the other companies are seeded.
 */
class HaulingSeeder extends Seeder
{
    private const CUSTOMER_OF_ROUTE = ['RTS-03-PLB' => 'CS-01', 'RTS-05-PLB' => 'CS-02'];

    private const CONTRACTS = ['CS-01' => ['destination', 0.005], 'CS-02' => ['lowest', 0.005], 'CS-03' => ['destination', 0.007]];

    private const MODELS = ['Hino 500 FM 260', 'Hino 500 FM 280', 'Mitsubishi Fuso FN 62', 'Isuzu Giga FVZ'];

    private Company $hl;

    public function run(): void
    {
        $D = BaseSeeder::sample();
        $H = $D['hauling'];
        $this->hl = Company::where('code', Company::HAULING)->firstOrFail();
        $c = ['company_id' => $this->hl->id];
        $contacts = Contact::pluck('id', 'code');

        $setting = Setting::create($c + [
            'advance_pct' => $H['advancePct'], 'fuel_tolerance_pct' => $H['fuelTolerancePct'],
            'fuel_price_port' => $H['fuelPrice']['port'], 'fuel_price_wsta' => $H['fuelPrice']['wsta'],
        ]);

        foreach ($H['pits'] as [$code, $name]) {
            Place::create($c + ['code' => $code, 'name' => $name, 'kind' => 'pit']);
        }
        foreach ($H['ports'] as [$code, $name]) {
            Place::create($c + ['code' => $code, 'name' => $name, 'kind' => 'port']);
        }
        $places = Place::where('company_id', $this->hl->id)->pluck('id', 'code');
        $wageRows = BaseSeeder::rows($H['wageCols'], $H['wages']);

        // standard liters recalibrated to what the sheet's trips actually used (user, 2026-10-30; see FuelStandards)
        $used = collect(BaseSeeder::rows($H['aggCols'], $H['byRoute']))->groupBy('key')
            ->map(fn ($rows) => $rows->sum(fn ($r) => $r['fuelPortL'] + $r['fuelWstaL']) / max(1, $rows->sum('expectedL')));
        foreach (BaseSeeder::rows($H['routeCols'], $H['routes']) as $r) {
            $wages = collect($wageRows)->where('route', $r['code'])->pluck('wagePerTrip');
            Route::create($c + [
                'code' => $r['code'], 'origin_id' => $places[$r['pit']], 'destination_id' => $places[$H['ports'][0][0]],
                'km' => $r['km'], 'standard_liters' => round($r['standardLiters'] * ($used[$r['code']] ?? 1)),
                'default_wage' => round($wages->avg() ?? 0, -3),
            ]);
        }
        $routes = Route::where('company_id', $this->hl->id)->get()->keyBy('code');

        $partners = Contact::where('is_partner', true)->pluck('id', 'name');
        foreach (BaseSeeder::rows($H['truckCols'], $H['trucks']) as $t) {
            $h = crc32($t['code']);
            Truck::create($c + [
                'code' => $t['code'], 'plate' => sprintf('KT %d %s%s', 8000 + $h % 1900, chr(65 + $h % 26), chr(65 + ($h >> 5) % 26)),
                'model' => self::MODELS[$h % 4], 'tank_liters' => 200, 'partner_id' => $t['own'] ? null : $partners[$t['partner']],
                'in_service_on' => '2024-0'.(1 + $h % 9).'-01',
                // Lark's amounts are per half-month (one base per half; user, 2026-11-24): the master keeps the month
                'leasing_per_month' => $t['leasingPerPeriod'] * 2, 'leasing_left' => $t['leasingLeft'],
                'dp_per_month' => $t['dpLeft'] ? 1500000 * 2 : 0, 'dp_left' => $t['dpLeft'],
            ]);
        }
        $trucks = Truck::where('company_id', $this->hl->id)->get()->keyBy('code');

        foreach ($wageRows as $w) {
            if (isset($trucks[$w['truck']], $routes[$w['route']])) {
                Wage::create(['truck_id' => $trucks[$w['truck']]->id, 'route_id' => $routes[$w['route']]->id, 'amount' => $w['wagePerTrip']]);
            }
        }

        foreach (self::CONTRACTS as $code => [$basis, $tolerance]) {
            foreach ($H['rateTonKm'] as $periodCode => $rate) {
                Rate::create($c + [
                    'customer_id' => $contacts[$code], 'valid_from' => Period::where('code', $periodCode)->value('starts_on'),
                    'rate_ton_km' => $rate, 'weight_basis' => $basis, 'shrink_tolerance_pct' => $tolerance,
                ]);
            }
        }

        $trips = $this->tripRows($H, $routes);
        $made = [];
        // who did what and when, as the admins would have: Berangkat in the morning, Tiba in the afternoon (Aktivitas terbaru)
        $admin = User::where('email', 'admin.hauling@armada.test')->value('id');
        foreach ($trips as $i => $t) {
            $trip = Trip::issue([
                'date' => $t['date'], 'truck_id' => $trucks[$t['truck']]->id, 'driver_id' => $contacts[$t['driver']],
                'route_id' => $routes[$t['route']]->id, 'customer_id' => $contacts[self::CUSTOMER_OF_ROUTE[$t['route']] ?? 'CS-03'],
                'do_number' => $t['doNo'],
            ]);
            $dest = $t['kgDestination'];
            $trip->update(['destination_kg' => $dest, 'pit_kg' => round($dest * (1.002 + 0.006 * $this->rnd($i + 1) ** 3), -1),
                'departed_by' => $admin, 'arrived_by' => $admin, 'arrived_at' => $trip->date->copy()->setTime(13, $i % 60)->shiftTimezone(BusinessTime::zone())->utc()]);
            $trip->forceFill(['created_at' => $trip->date->copy()->setTime(6, $i % 60)->shiftTimezone(BusinessTime::zone())->utc()])->saveQuietly();
            $made[] = ['trip' => $trip, 'port' => $t['fuelPortL'], 'wsta' => $t['fuelWstaL']];
        }

        $this->fuelClaims($made, $setting);
        $this->expenses($H, $trucks);

        // the three Surat Tugas of the last day whose results are not in yet
        foreach ([['AL 08', 'D-06', 'RTS-03-PLB', '9184'], ['BR 02', 'D-04', 'RTS-03-PLB', '9190'], ['AL 10', 'D-13', 'RTS-05-PLB', '9203']] as [$truck, $driver, $route, $do]) {
            Trip::issue([
                'date' => '2026-10-27', 'truck_id' => $trucks[$truck]->id, 'driver_id' => $contacts[$driver],
                'route_id' => $routes[$route]->id, 'customer_id' => $contacts[self::CUSTOMER_OF_ROUTE[$route] ?? 'CS-03'], 'do_number' => $do,
                'departed_by' => $admin,
            ])->forceFill(['created_at' => BusinessTime::at('2026-10-27 15:30')])->saveQuietly();
        }
    }

    /** The 70 real trips plus trips rebuilt from each truck's period totals, sorted by date. */
    private function tripRows(array $H, $routes): array
    {
        $real = BaseSeeder::rows($H['tripCols'], $H['trips']);
        $drivers = array_values(array_filter(array_keys(BaseSeeder::sample()['people']), fn ($c) => $c[0] === 'D'));
        // the sheet's aggregates are per Lark cut (15–30 Sep, 1–27 Okt: sample.json larkPeriods), not per half-month; trips land in the half-months by date
        $periods = collect(BaseSeeder::sample()['larkPeriods'])->mapWithKeys(fn ($l) => [$l['id'] => (object) [
            'starts_on' => \Illuminate\Support\Carbon::parse($l['from']), 'ends_on' => \Illuminate\Support\Carbon::parse($l['to']),
        ]]);
        $rows = $real;

        foreach (BaseSeeder::rows($H['aggCols'], $H['byTruck']) as $n => $agg) {
            $p = $periods[$agg['period']];
            $from = $p->starts_on->toDateString();
            $to = $p->ends_on->toDateString();
            $mine = array_values(array_filter($real, fn ($t) => $t['truck'] === $agg['key'] && $t['date'] >= $from && $t['date'] <= $to));
            $count = $agg['trips'] - count($mine);
            if ($count <= 0) {
                continue;
            }
            $rate = $H['rateTonKm'][$agg['period']];
            $realKm = fn ($t) => $routes[$t['route']]->km * $t['kgDestination'];
            $kg = $agg['kg'] - array_sum(array_column($mine, 'kgDestination'));
            $km = ($agg['income'] * 1000 / $rate - array_sum(array_map($realKm, $mine))) / max(1, $kg);
            $route = $routes->sortBy(fn ($r) => abs($r->km - $km))->first()->code;
            $driver = collect($mine)->countBy('driver')->sortDesc()->keys()->first() ?? $drivers[$n % count($drivers)];
            $days = $p->starts_on->diffInDays($p->ends_on) + 1;
            $active = max(1, ($agg['activeDays'] ?? $count) - count(array_unique(array_column($mine, 'date'))));
            $port = $agg['fuelPortL'] - array_sum(array_column($mine, 'fuelPortL'));
            $wsta = $agg['fuelWstaL'] - array_sum(array_column($mine, 'fuelWstaL'));

            for ($i = 0; $i < $count; $i++) {
                $rows[] = [
                    'date' => $p->starts_on->copy()->addDays((intdiv(($i % $active) * $days, $active) + $n) % $days)->toDateString(), // staggered per truck
                    'truck' => $agg['key'], 'driver' => $driver, 'route' => $route, 'kgDestination' => round($kg / $count, -1),
                    'doNo' => (string) (1000 + crc32($agg['key'].$agg['period'].$i) % 9000),
                    'fuelPortL' => max(0, round($port / $count)), 'fuelWstaL' => max(0, round($wsta / $count)),
                ];
            }
        }
        usort($rows, fn ($a, $b) => [$a['date'], $a['truck']] <=> [$b['date'], $b['truck']]);

        return $rows;
    }

    /** One claim per truck, driver and day; recent ones still wait, older over-tolerance ones had their excess deducted. */
    private function fuelClaims(array $made, Setting $setting): void
    {
        foreach (collect($made)->groupBy(fn ($m) => $m['trip']->date->toDateString().'|'.$m['trip']->truck_id.'|'.$m['trip']->driver_id) as $group) {
            $first = $group->first()['trip'];
            $claim = FuelClaim::create([
                'company_id' => $this->hl->id, 'number' => Numbers::next(FuelClaim::class, $this->hl->id, 'KL', $first->date),
                'date' => $first->date, 'truck_id' => $first->truck_id, 'driver_id' => $first->driver_id,
                'port_liters' => $group->sum('port'), 'wsta_liters' => $group->sum('wsta'),
                'port_price' => $setting->fuel_price_port, 'wsta_price' => $setting->fuel_price_wsta,
            ]);
            $claim->syncTrips($group->pluck('trip.id')->all());
            $claim->forceFill(['created_at' => $first->date->copy()->setTime(18, 0)->shiftTimezone(BusinessTime::zone())->utc(), 'created_by' => User::where('email', 'admin.hauling@armada.test')->value('id')])->save(); // entered the evening of the trip
            $date = $first->date->toDateString();
            $over = $claim->isOver($setting);
            if ($date >= '2026-10-23' || ($over && $date >= '2026-10-18')) {
                continue; // pending
            }
            $over ? $claim->deductExcess($setting) : $claim->approve();
            $claim->update(['decided_at' => $first->date->copy()->addDay()->setTime(9, 0)->shiftTimezone(BusinessTime::zone())->utc(), 'decided_by' => User::where('email', 'hauling@armada.test')->value('id')]); // decided the next morning by the Kepala
        }
    }

    private function expenses(array $H, $trucks): void
    {
        $rows = [
            ['2026-09-16', 'AL 07', 'toll', 85000, 'Tol Samarinda–Bontang'], ['2026-09-21', 'HRN 12', 'tire', 1850000, 'Ban belakang pecah di KM 32'],
            ['2026-09-27', 'AL 11', 'fine', 250000, 'Muatan lebih'], ['2026-10-03', 'BR 02', 'tire', 75000, 'Tambal ban'],
            ['2026-10-09', 'AL 81', 'tire', 2100000, 'Ganti ban depan kiri'], ['2026-10-15', 'AL 10', 'parking', 20000, 'Parkir pelabuhan'],
            ['2026-10-18', 'AL 03', 'toll', 85000, null], ['2026-10-20', 'AL 11', 'fine', 250000, 'Lampu belakang mati'],
            ['2026-10-22', 'AL 81', 'tire', 60000, 'Tambal ban'], ['2026-10-24', 'BR 02', 'tow', 1500000, 'Mogok di tanjakan, derek ke WSTA'],
        ];
        // the sheet's September workshop total per truck, less the jobs the workshop seeder bills one by one (WorkshopBilling)
        $billed = collect(BaseSeeder::rows(BaseSeeder::sample()['workshop']['lineCols'], BaseSeeder::sample()['workshop']['lines']))
            ->filter(fn ($l) => $l['outDate'] >= '2026-09-13' && $l['outDate'] <= '2026-09-30')
            ->groupBy('vehicle')->map(fn ($lines) => $lines->sum(fn ($l) => $l['qty'] * $l['price']));
        foreach ($H['partsSept'] as $truck => $amount) {
            if ($rest = $amount - ($billed[$truck] ?? 0)) {
                $rows[] = ['2026-09-23', $truck, 'workshop', $rest, 'Rekap Bengkel WSTA 13–23 Sep (sheet)'];
            }
        }
        foreach (collect($rows)->sortBy(0) as [$date, $truck, $kind, $amount, $note]) {
            Expense::create([
                'company_id' => $this->hl->id, 'number' => Numbers::next(Expense::class, $this->hl->id, 'BL', $date),
                'date' => $date, 'truck_id' => $trucks[$truck]->id, 'kind' => $kind, 'amount' => $amount, 'note' => $note,
            ]);
        }
    }

    private function rnd(int $i): float
    {
        $x = sin($i * 12.9898) * 43758.5453;

        return $x - floor($x);
    }
}
