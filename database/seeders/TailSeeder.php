<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Contact;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\InvoicePayment;
use App\Models\Hauling\Settlement;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Slip;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Item;
use App\Models\Kantin\DayTotal;
use App\Models\Kantin\Sale;
use App\Models\Period;
use App\Models\Purchase;
use App\Models\PurchasePayment;
use App\Models\Shared\Employee;
use App\Models\Shared\OperatingCost;
use App\Models\Shared\PaySlip;
use App\Models\Workshop\Commission;
use App\Models\User;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\Opname;
use App\Models\Workshop\WorkOrder;
use App\Models\ChangeLog;
use App\Models\Hauling\Route;
use Illuminate\Support\Facades\Auth;
use App\Services\Numbers;
use App\Services\Payroll;
use App\Services\Workshop\Commissions;
use App\Support\BusinessTime;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

/**
 * MOCKED, not Lark's: the rest of Okt periode 2 (the sample's trips stop on 27 Oct), then every day up to yesterday: TODAY is
 * 15 Jan 2027, the first day of Jan periode 2 (user, 2026-12-19: the demo is in January, the data runs through Jan periode 1).
 * Natal and New Year are off and the days around them quieter (pace). Every period that ended 3+ days ago is closed as a
 * month really closes (closeAll); Jan periode 1 has just ended and waits. Move TODAY to move the whole tail. Hauling replays each truck's own pattern of 15–27 Okt (active days, rit per day, driver, route, tonnes),
 * Bengkel and Kantin (which the sample has nothing of after September) replay September's work orders and cashier sales
 * from 15 Okt. Deterministic: the same database every time.
 */
class TailSeeder extends Seeder
{
    public const TODAY = '2027-01-15'; // tests freeze "today" here too (tests/TestCase.php)

    private const TRIPS_FROM = '2026-10-28'; // to yesterday: today's Surat Tugas are still on the road

    private const SHOP_FROM = '2026-10-15'; // to the day before yesterday

    /** Nothing runs; and the days people are away (cuti bersama, New Year's Eve), at half pace. */
    private const OFF = ['2026-12-25', '2027-01-01'];

    private const HALF = ['2026-12-24', '2026-12-26', '2026-12-31'];

    /** TODAY moved by $days, as Y-m-d. */
    private static function day(int $days): string
    {
        return Carbon::parse(self::TODAY)->addDays($days)->toDateString();
    }

    private static function pace(Carbon $d): float
    {
        return in_array($d->toDateString(), self::OFF) ? 0.0 : (in_array($d->toDateString(), self::HALF) ? 0.5 : 1.0);
    }

    /** The periods closed by today (ended three days ago or more): slips, settlements, commissions, payroll, invoices. */
    private static function closed(Company $hl): array
    {
        return Period::where('company_id', $hl->id)->where('starts_on', '>=', '2026-10-01')->where('ends_on', '<=', self::day(-3))->orderBy('starts_on')->pluck('code')->all();
    }

    private int $n = 1000;

    public function run(): void
    {
        $hl = Company::where('code', Company::HAULING)->firstOrFail();
        $ws = Company::where('code', Company::WORKSHOP)->firstOrFail();
        $kt = Company::where('code', Company::KANTIN)->firstOrFail();

        $this->fillPriceGaps($ws, $kt);
        $this->restock($ws, WorkOrder::withoutGlobalScopes()->where('company_id', $ws->id)->where('number', 'like', 'TA-%')->with('lines')->get()->flatMap->lines, 0.9);
        $this->settleSeptember($ws);
        $this->restock($kt, Sale::withoutGlobalScopes()->where('company_id', $kt->id)->with('lines')->get()->flatMap->lines, 0.6);
        $stays = $this->workshop($ws);
        $this->hauling($hl, $stays);
        $this->kantin($kt);
        $this->costs($ws, $kt);
        $this->roster($hl, $ws, $kt);
        $this->closeAll($hl, $ws, $kt);
        $this->invoices($hl);
        $this->settleWorkshop($ws);
        $this->opnames($ws, $kt);
        $this->changes($hl, $ws, $kt);
    }

    /**
     * Weekly supplier purchases of what the replayed jobs and sales use (September's own stock was bought for September), so
     * the stock stays positive and the cost known: without them every part would be sold "tanpa HPP". Some on credit, the old ones part-paid.
     */
    private function restock(Company $company, $lines, float $factor): void
    {
        $items = Item::where('company_id', $company->id)->where('kind', '!=', 'service')->where('buy_price', '>', 0)->get()->keyBy('id'); // the sheet has no buy price for many parts: those stay as they are
        $week = $lines->filter(fn ($l) => isset($items[$l->item_id]))->groupBy('item_id')->map(fn ($g) => $g->sum('qty') * $factor);
        $suppliers = Purchase::withoutGlobalScopes()->where('company_id', $company->id)->distinct()->pluck('contact_id')->values();
        // terms by company: the workshop's parts houses give 30 days, the grosir 14; what was paid, when, as a share of the bill, by week
        $workshop = $company->code === Company::WORKSHOP;
        $terms = $workshop ? 30 : 14;
        // [days after the purchase, share]: most paid around the due date, one part-paid, the last ones not due yet; the
        // workshop's week 4 and the kantin's week 6 were forgotten and are late today
        $busy = [1.0, 1.15, 0.95, 1.2, 1.05, 1.1, 1.0, 1.15, 0.9]; // no two weeks buy the same: a busier week, a quiet one, and each part a little different
        $weeks = [];
        for ($d = Carbon::parse(self::SHOP_FROM); $d->lte(self::day(-5)); $d->addWeek()) {
            $weeks[] = $d->toDateString();
        }

        foreach ($weeks as $w => $date) {
            $credit = $w % 3 !== 2;
            $purchase = Purchase::create(['company_id' => $company->id, 'number' => Numbers::next(Purchase::class, $company->id, 'PB', $date),
                'supplier_invoice' => 'INV-'.str_replace('-', '', substr($date, 2)).'-'.$company->id, 'date' => $date,
                'contact_id' => $suppliers[$w % $suppliers->count()], 'payment' => $credit ? 'credit' : 'cash',
                'due_on' => $credit ? Carbon::parse($date)->addDays($terms)->toDateString() : null]);
            foreach ($week as $itemId => $qty) {
                $jitter = 1 + ((crc32("{$itemId}-{$w}") % 21) - 10) / 100; // ±10 %, the same every seed
                $purchase->lines()->create(['item_id' => $itemId, 'qty' => max(1, (int) ceil($qty * $busy[$w % count($busy)] * $jitter)), 'price' => $items[$itemId]->buy_price]);
            }
            $purchase->post();
            // paid a day or two either side of the due date if that is before today; one week part-paid, one forgotten (late today)
            [$after, $share] = [$terms - 3 + ($w % 5), $w === 1 ? 0.6 : 1.0];
            $forgotten = ! $workshop && $w === 6; // one small kantin bill, late today
            if ($workshop && $w === 4) {
                $after = $terms + 27; // the workshop's one paid a month late
            }
            if ($credit && ! $forgotten && Carbon::parse($date)->addDays($after)->lt(self::TODAY)) {
                $total = $purchase->fresh()->total;
                $first = $share < 1 ? round($total * $share, -3) : $total;
                PurchasePayment::create(['purchase_id' => $purchase->id, 'date' => Carbon::parse($date)->addDays($after)->toDateString(), 'amount' => $first, 'note' => $share < 1 ? 'Cicilan' : 'Lunas']);
                if ($share < 1 && Carbon::parse($date)->addDays($after + 25)->lt(self::TODAY)) {
                    PurchasePayment::create(['purchase_id' => $purchase->id, 'date' => Carbon::parse($date)->addDays($after + 25)->toDateString(), 'amount' => $total - $first, 'note' => 'Lunas']);
                }
            }
        }
    }

    /**
     * September's credit purchases (from the sheet, none paid there) as a workshop really pays: most settled around their due
     * date (late ones a week or two after), the big one in two instalments, a small one forgotten. [purchase number => [date, amount|null for all]]
     */
    private function settleSeptember(Company $ws): void
    {
        $pay = ['PB-2609-0001' => [['2026-10-21', null]], 'PB-2609-0002' => [['2026-10-24', null]], 'PB-2609-0004' => [['2026-10-27', null]],
            'PB-2609-0005' => [['2026-11-05', null]], 'PB-2609-0007' => [['2026-10-21', 30000000], ['2026-11-05', 10000000], ['2026-11-20', 7750000]]];
        foreach (Purchase::withoutGlobalScopes()->where('company_id', $ws->id)->whereIn('number', array_keys($pay))->get() as $purchase) {
            foreach ($pay[$purchase->number] as [$date, $amount]) {
                PurchasePayment::create(['purchase_id' => $purchase->id, 'date' => $date, 'amount' => $amount ?? $purchase->total, 'note' => $amount ? 'Cicilan' : 'Lunas']);
            }
        }
    }

    /**
     * The sheet's price gaps, mended from Okt on as a shop would once it noticed: the parts Lark had no purchase price for
     * get one (70 % of the selling price, as the priced parts run), so the replay buys them and their HPP is known; the five
     * drinks Lark sold below cost get a selling price a quarter above cost. September keeps what the sheet had.
     */
    private function fillPriceGaps(Company $ws, Company $kt): void
    {
        foreach (Item::where('company_id', $ws->id)->where('kind', '!=', 'service')->where('sell_price', '>', 0)->where(fn ($q) => $q->whereNull('buy_price')->orWhere('buy_price', 0))->get() as $item) {
            $item->update(['buy_price' => round($item->sell_price * 0.7, -3)]);
        }
        foreach (Item::where('company_id', $kt->id)->where('sell_price', '>', 0)->whereColumn('buy_price', '>', 'sell_price')->get() as $item) {
            $item->update(['sell_price' => ceil($item->buy_price * 1.25 / 500) * 500]);
        }
    }

    /** @param array<string, array<string, true>> $stays truck code => the days it stood in the workshop overnight */
    private function hauling(Company $hl, array $stays): void
    {
        $setting = Setting::for($hl->id);
        $admin = User::where('email', 'admin.hauling@armada.test')->value('id');
        $kepala = User::where('email', 'hauling@armada.test')->value('id');
        $zone = BusinessTime::zone();
        $code = Truck::where('company_id', $hl->id)->pluck('code', 'id');

        // what each truck burned against the standard in October's claims: some always above it, some below, so approvals and deductions both show
        $burn = FuelClaim::withoutGlobalScopes()->where('date', '>=', '2026-10-01')->where('standard_liters', '>', 0)->get()->groupBy('truck_id')
            ->map(fn ($c) => ($c->sum('port_liters') + $c->sum('wsta_liters')) / $c->sum('standard_liters'));

        // each truck as it ran 15–27 Okt: how often, how many rit a day, its routes (with their customers) and drivers
        $profile = Trip::withoutGlobalScopes()->whereBetween('date', ['2026-10-15', '2026-10-27'])->get()->groupBy('truck_id')->map(function ($t) use ($burn) {
            $days = $t->map(fn ($x) => $x->date->toDateString())->unique()->count();
            $kg = $t->avg('destination_kg') ?: 28000;

            return ['ratio' => $days / 13, 'per' => $t->count() / $days, 'kg' => $kg, 'burn' => $burn[$t->first()->truck_id] ?? 1.0,
                'routes' => $t->groupBy('route_id')->map(fn ($r) => ['route' => $r->first()->route_id, 'customer' => $r->first()->customer_id, 'n' => $r->count()])->sortByDesc('n')->values(),
                'drivers' => $t->countBy('driver_id')->sortDesc()->keys()->all()];
        });
        $relief = Trip::withoutGlobalScopes()->distinct()->pluck('driver_id')->all();

        // the partners' trucks, quiet in Lark's October (AK 1 not on the road at all), run most days from then on, about as much as a busy truck of our own, on the two routes that
        // leave the most after fuel and wage, at or under standard: their settlements clear the loss carried from Lark and pay out (user, 2026-12-19)
        $price = (Setting::for($hl->id)->fuel_price_port + Setting::for($hl->id)->fuel_price_wsta) / 2;
        $best = Trip::withoutGlobalScopes()->whereBetween('date', ['2026-10-15', '2026-10-27'])->get()->groupBy(fn ($t) => $t->route_id.'|'.$t->customer_id)
            ->filter(fn ($r) => $r->count() >= 15)
            ->sortByDesc(fn ($r) => $r->avg('income') - $r->avg('standard_liters') * $price - $r->avg('wage'))->take(2)
            ->map(fn ($r) => ['route' => $r->first()->route_id, 'customer' => $r->first()->customer_id, 'n' => $r->count()])->values();
        $mains = $profile->map(fn ($p) => $p['drivers'][0])->all();
        $spare = array_values(array_diff($relief, $mains));
        foreach (Truck::where('company_id', $hl->id)->whereNotNull('partner_id')->orderBy('id')->get() as $i => $truck) {
            $p = $profile[$truck->id] ?? ['kg' => 28000, 'burn' => 0.95, 'drivers' => [$spare[$i % count($spare)]]];
            $profile[$truck->id] = ['ratio' => 0.55, 'per' => 1.3, 'kg' => max($p['kg'], 28000), 'burn' => min($p['burn'], 0.95), 'routes' => $best, 'drivers' => $p['drivers']];
        }

        $made = [];
        for ($d = Carbon::parse(self::TRIPS_FROM); $d->lte(self::day(-1)); $d->addDay()) {
            $date = $d->toDateString();
            if (! $pace = self::pace($d)) {
                continue;
            }
            foreach ($profile as $truckId => $p) {
                if (isset($stays[$code[$truckId]][$date]) || $this->rnd() > min(0.95, $p['ratio'] * $pace * ($d->isSunday() ? 0.5 : 1.2))) {
                    continue;
                }
                for ($k = 0, $rit = max(1, (int) round($p['per'] + $this->rnd() - 0.5)); $k < $rit; $k++) {
                    $i = ++$this->n;
                    // a truck's main route most of the time, its other ones now and then; its usual driver, a relief one in one trip of eight
                    $pick = $this->rnd() * $p['routes']->sum('n');
                    $route = $p['routes']->first(fn ($r) => ($pick -= $r['n']) <= 0) ?? $p['routes']->first();
                    $driver = $this->rnd() < 0.12 ? $relief[(int) ($this->rnd() * count($relief))] : $p['drivers'][0];
                    $dest = round($p['kg'] * (0.94 + 0.12 * $this->rnd()), -1);
                    $trip = Trip::issue([
                        'date' => $date, 'truck_id' => $truckId, 'driver_id' => $driver, 'route_id' => $route['route'],
                        'customer_id' => $route['customer'], 'do_number' => (string) (9300 + $i - 1000),
                    ]);
                    $made_at = $trip->date->copy()->setTime(6, $i % 60)->shiftTimezone($zone)->utc();
                    $trip->forceFill(['created_at' => $made_at])->saveQuietly();
                    if ($this->rnd() < 0.02) { // a Surat Tugas that never left
                        $trip->timestamps = false; // its last change is that morning, not the seeding moment (Aktivitas terbaru)
                        $trip->forceFill(['status' => 'cancelled', 'updated_at' => $made_at->copy()->addHour()])->saveQuietly();

                        continue;
                    }
                    $trip->update(['destination_kg' => $dest, 'pit_kg' => round($dest * (1.002 + 0.006 * $this->rnd() ** 3), -1),
                        'departed_by' => $admin, 'arrived_by' => $admin, 'arrived_at' => $trip->date->copy()->setTime(13, $i % 60)->shiftTimezone($zone)->utc()]);
                    $liters = $trip->standard_liters * $p['burn'] * (0.88 + 0.24 * $this->rnd());
                    $made[] = ['trip' => $trip, 'port' => round($liters * 0.6), 'wsta' => round($liters * 0.4)];
                }
            }
        }

        // one claim per truck, driver and day; the last days wait, the rest were decided the next morning (as HaulingSeeder)
        foreach (collect($made)->groupBy(fn ($m) => $m['trip']->date->toDateString().'|'.$m['trip']->truck_id.'|'.$m['trip']->driver_id) as $group) {
            $first = $group->first()['trip'];
            $claim = FuelClaim::create([
                'company_id' => $hl->id, 'number' => Numbers::next(FuelClaim::class, $hl->id, 'KL', $first->date),
                'date' => $first->date, 'truck_id' => $first->truck_id, 'driver_id' => $first->driver_id,
                'port_liters' => $group->sum('port'), 'wsta_liters' => $group->sum('wsta'),
                'port_price' => $setting->fuel_price_port, 'wsta_price' => $setting->fuel_price_wsta,
            ]);
            $claim->syncTrips($group->pluck('trip.id')->all());
            $claim->forceFill(['created_at' => $first->date->copy()->setTime(18, 0)->shiftTimezone($zone)->utc(), 'created_by' => $admin])->save();
            $date = $first->date->toDateString();
            $over = $claim->isOver($setting);
            if ($date >= self::day(-4) || ($over && $date >= self::day(-9))) {
                continue;
            }
            $over ? $claim->deductExcess($setting) : $claim->approve();
            $claim->update(['decided_at' => $first->date->copy()->addDay()->setTime(9, 0)->shiftTimezone($zone)->utc(), 'decided_by' => $kepala]);
        }

        // a month on, the sample's own pending claims and its three Surat Tugas of 27 Okt have long been dealt with
        foreach (FuelClaim::withoutGlobalScopes()->where('company_id', $hl->id)->where('status', 'pending')->where('date', '<', self::day(-9))->get() as $claim) {
            $claim->isOver($setting) ? $claim->deductExcess($setting) : $claim->approve();
            $claim->update(['decided_at' => $claim->date->copy()->addDays(2)->setTime(9, 0)->shiftTimezone($zone)->utc(), 'decided_by' => $kepala]);
        }
        foreach (Trip::withoutGlobalScopes()->where('company_id', $hl->id)->where('status', 'open')->get() as $trip) {
            $trip->update(['destination_kg' => $profile[$trip->truck_id]['kg'], 'pit_kg' => round($profile[$trip->truck_id]['kg'] * 1.004, -1), 'arrived_by' => $admin,
                'arrived_at' => $trip->date->copy()->addDay()->setTime(10, 0)->shiftTimezone($zone)->utc()]);
        }
        // today's: the Surat Tugas that left this morning
        foreach ($profile->take(3) as $truckId => $p) {
            Trip::issue(['date' => self::TODAY, 'truck_id' => $truckId, 'driver_id' => $p['drivers'][0], 'route_id' => $p['routes'][0]['route'],
                'customer_id' => $p['routes'][0]['customer'], 'do_number' => (string) (9900 + $truckId), 'departed_by' => $admin])
                ->forceFill(['created_at' => BusinessTime::at(self::TODAY.' 06:30')])->saveQuietly();
        }

        $trucks = Truck::where('company_id', $hl->id)->pluck('id', 'code');
        foreach ([
            ['2026-10-29', 'AL 07', 'toll', 85000, 'Tol Samarinda–Bontang'], ['2026-10-31', 'AL 10', 'parking', 20000, 'Parkir pelabuhan'],
            ['2026-11-03', 'HRN 12', 'tire', 1950000, 'Ban belakang aus'], ['2026-11-05', 'AL 11', 'fine', 250000, 'Muatan lebih'],
            ['2026-11-07', 'BR 02', 'tire', 80000, 'Tambal ban'], ['2026-11-10', 'AL 03', 'tow', 1200000, 'Mogok, derek ke WSTA'],
            ['2026-11-12', 'AL 81', 'toll', 85000, null],
            ['2026-11-17', 'AL 10', 'parking', 20000, 'Parkir pelabuhan'], ['2026-11-20', 'BR 02', 'tire', 2100000, 'Ganti ban depan'],
            ['2026-11-24', 'AL 08', 'toll', 85000, null], ['2026-11-28', 'HRN 12', 'parking', 20000, 'Parkir pelabuhan'],
            ['2026-12-02', 'AL 03', 'tire', 2250000, 'Ganti ban belakang'], ['2026-12-04', 'AL 07', 'toll', 85000, 'Tol Samarinda–Bontang'],
            ['2026-12-08', 'AL 11', 'fine', 300000, 'Muatan lebih'], ['2026-12-11', 'BR 02', 'tow', 1350000, 'Patah as, derek ke WSTA'],
            ['2026-12-15', 'AL 10', 'parking', 20000, 'Parkir pelabuhan'], ['2026-12-17', 'AL 81', 'tire', 95000, 'Tambal ban'],
            ['2026-12-21', 'HRN 12', 'toll', 85000, null], ['2026-12-29', 'AL 07', 'tire', 2400000, 'Ganti ban depan'],
            ['2027-01-04', 'AL 08', 'parking', 20000, 'Parkir pelabuhan'], ['2027-01-07', 'AL 03', 'fine', 250000, 'Muatan lebih'],
            ['2027-01-11', 'AL 11', 'tow', 1100000, 'Mogok, derek ke WSTA'], ['2027-01-13', 'BR 02', 'toll', 85000, null],
        ] as [$date, $truck, $kind, $amount, $note]) {
            Expense::create([
                'company_id' => $hl->id, 'number' => Numbers::next(Expense::class, $hl->id, 'BL', $date),
                'date' => $date, 'truck_id' => $trucks[$truck], 'kind' => $kind, 'amount' => $amount, 'note' => $note,
            ]);
        }
    }

    /**
     * September's finished jobs again at the sheet's pace (about two a weekday, 3 jt each: Sep periode 2 had 55 jt of lines in a week),
     * a few cheap ones on outside vehicles, and the odd long stay (a truck off the road for days). Returns those stays.
     */
    private function workshop(Company $ws): array
    {
        $templates = WorkOrder::withoutGlobalScopes()->where('company_id', $ws->id)->whereNotNull('out_at')->where('number', 'like', 'TA-%')
            ->with('lines.mechanics', 'mechanics', 'vehicle')->orderBy('number')->get();
        $cheap = $templates->filter(fn ($t) => $t->total < 1500000)->values();
        $heavy = $templates->filter(fn ($t) => $t->total > 5000000)->values();
        $outside = Vehicle::where('company_id', $ws->id)->whereIn('code', ['KT 8812 AB', 'KT 1934 CD'])->get()->values();
        // a truck comes in as often as it runs (its rit 15–27 Okt), not on the truck September's job was on: replaying the same
        // overhaul on one truck every two weeks drowned the mitra trucks' profit (user, 2026-12-19); its usual driver brings it
        $vehicles = Vehicle::where('company_id', $ws->id)->get()->keyBy('code');
        $use = Trip::withoutGlobalScopes()->whereBetween('date', ['2026-10-15', '2026-10-27'])->with('truck')->get()->groupBy('truck_id')
            ->map(fn ($t) => ['vehicle' => $vehicles[$t->first()->truck->code] ?? null, 'driver' => $t->countBy('driver_id')->sortDesc()->keys()->first(), 'n' => $t->count()])
            ->filter(fn ($u) => $u['vehicle'])->values();
        $truck = function () use ($use) {
            $x = $this->rnd() * $use->sum('n');
            foreach ($use as $u) { // a plain loop: an arrow fn would subtract from a copy of $x and always land on the last truck
                if (($x -= $u['n']) <= 0) {
                    return $u;
                }
            }

            return $use->last();
        };
        $stays = [];
        $k = 0;

        for ($d = Carbon::parse(self::SHOP_FROM); $d->lte(self::day(-2)); $d->addDay()) {
            $orders = (int) round(($d->isSunday() ? (int) ($this->rnd() < 0.2) : 1 + (int) ($this->rnd() < 0.7)) * self::pace($d));
            for ($j = 0; $j < $orders; $j++) {
                $k++;
                $date = $d->toDateString();
                $external = $k % 5 === 0;
                $long = ! $external && $k % 13 === 0;
                $t = $external ? $cheap[$k % $cheap->count()] : ($long ? $heavy[$k % $heavy->count()] : $templates[$k % $templates->count()]);
                $in = $external ? null : $truck();
                $vehicle = $external ? $outside[$k % $outside->count()] : $in['vehicle'];
                $r = $this->rnd();
                $nights = $long ? 4 + ($k % 3) : ($external ? 0 : ($r < 0.6 ? 0 : ($r < 0.8 ? 1 : ($r < 0.92 ? 2 : 3))));
                $nights = min($nights, (int) $d->diffInDays(self::day(-1))); // finished by yesterday at the latest, never later today
                $payment = $external ? ($k % 2 ? 'cash' : 'credit') : 'credit';
                $wo = WorkOrder::create([
                    'company_id' => $ws->id, 'number' => Numbers::next(WorkOrder::class, $ws->id, 'WO', $date), 'vehicle_id' => $vehicle->id,
                    'contact_id' => $external ? $vehicle->contact_id : null, 'driver_id' => $external ? null : $in['driver'],
                    'in_at' => BusinessTime::at("$date 08:00"), 'out_at' => BusinessTime::at($d->copy()->addDays($nights)->toDateString().' 16:00'),
                    'payment' => $payment,
                ]);
                $wo->mechanics()->attach($t->mechanics->pluck('id'));
                foreach ($t->lines as $l) {
                    $wo->lines()->create(['item_id' => $l->item_id, 'qty' => $l->qty, 'price' => $l->price])->mechanics()->attach($l->mechanics->pluck('id'));
                }
                $wo->post();
                if ($external && $payment === 'credit' && $date < self::day(-40)) {
                    $wo->receipts()->create(['date' => $wo->out_at->toDateString(), 'amount' => round($wo->total / 2, -3), 'note' => 'Cicilan']);
                }
                for ($n = 0; $n <= $nights && $nights > 0 && ! $external; $n++) { // overnight = off the road; a same-day visit still ran
                    $stays[$vehicle->code][$d->copy()->addDays($n)->toDateString()] = true;
                }
            }
        }

        return $stays;
    }

    /** Day totals as the sheet had them (September's average, jittered, every day but Sunday) plus two or three cashier notes a day. */
    private function kantin(Company $kt): void
    {
        $day = DayTotal::withoutGlobalScopes()->where('company_id', $kt->id)->selectRaw('AVG(amount) amount, AVG(hpp) hpp, AVG(sales_count) n')->toBase()->first();
        $templates = Sale::withoutGlobalScopes()->where('company_id', $kt->id)->with('lines')->orderBy('number')->get();
        $items = Item::where('company_id', $kt->id)->get()->keyBy('id');
        $k = 0;

        for ($d = Carbon::parse(self::SHOP_FROM); $d->lte(self::day(-2)); $d->addDay()) {
            if ($d->isSunday() || ! $pace = self::pace($d)) {
                continue;
            }
            $date = $d->toDateString();
            $f = (0.75 + 0.5 * $this->rnd()) * $pace;
            DayTotal::create(['company_id' => $kt->id, 'date' => $date, 'sales_count' => (int) round($day->n * $f), 'amount' => round($day->amount * $f, -2),
                'hpp' => round($day->hpp * $f, -2), 'note' => 'Rekap harian (contoh)']);
            for ($i = 0, $notes = max(1, (int) round((2 + (int) ($this->rnd() * 2)) * $pace)); $i < $notes; $i++) {
                $t = $templates[$k++ % $templates->count()];
                $sale = Sale::create(['company_id' => $kt->id, 'number' => Numbers::next(Sale::class, $kt->id, 'KS', $date), 'date' => $date,
                    'contact_id' => $t->contact_id, 'payment' => $t->payment]);
                foreach ($t->lines as $l) {
                    $sale->lines()->create(['item_id' => $l->item_id, 'qty' => $l->qty, 'price' => $items[$l->item_id]->sell_price]);
                }
                $sale->post();
                $sale->forceFill(['created_at' => BusinessTime::at(sprintf('%s %02d:%02d', $date, 7 + (int) ($this->rnd() * 9), (int) ($this->rnd() * 60)))])->saveQuietly(); // rung up in the cashier's day, not at seeding time
            }
        }
    }

    private function costs(Company $ws, Company $kt): void
    {
        foreach ([
            [$ws, '2026-10-25', 'electricity', 2150000, 'Listrik bengkel Okt'], [$ws, '2026-11-03', 'supplies', 480000, 'Lap, sarung tangan, kuas'],
            [$ws, '2026-11-05', 'rent', 4500000, 'Sewa lahan bengkel Nov'], [$kt, '2026-10-26', 'electricity', 450000, 'Listrik kantin Okt'],
            [$kt, '2026-11-04', 'supplies', 320000, 'Gas dan kemasan'], [$kt, '2026-11-08', 'water', 90000, null],
            [$ws, '2026-11-20', 'supplies', 520000, 'Oli bekas dan majun'], [$kt, '2026-11-19', 'supplies', 280000, 'Gas dan kemasan'],
            [$ws, '2026-11-25', 'electricity', 2310000, 'Listrik bengkel Nov'], [$kt, '2026-11-26', 'electricity', 470000, 'Listrik kantin Nov'],
            [$ws, '2026-12-03', 'supplies', 450000, 'Lap, sarung tangan, kuas'], [$ws, '2026-12-05', 'rent', 4500000, 'Sewa lahan bengkel Des'],
            [$kt, '2026-12-04', 'supplies', 340000, 'Gas dan kemasan'], [$kt, '2026-12-09', 'water', 95000, null],
            [$ws, '2026-12-16', 'supplies', 560000, 'Oli bekas dan majun'], [$kt, '2026-12-17', 'supplies', 300000, 'Gas dan kemasan'],
            [$ws, '2026-12-28', 'electricity', 2240000, 'Listrik bengkel Des'], [$kt, '2026-12-28', 'electricity', 430000, 'Listrik kantin Des'],
            [$ws, '2027-01-05', 'rent', 4500000, 'Sewa lahan bengkel Jan'], [$kt, '2027-01-06', 'supplies', 330000, 'Gas dan kemasan'],
            [$ws, '2027-01-08', 'supplies', 470000, 'Lap, sarung tangan, kuas'], [$kt, '2027-01-12', 'water', 95000, null],
        ] as [$company, $date, $kind, $amount, $note]) {
            OperatingCost::record(['date' => $date, 'kind' => $kind, 'amount' => $amount, 'note' => $note], $company->id);
        }
    }

    /**
     * Every closed period invoiced at its end (due 30 days on), paid the way the three customers pay, so every state is in view
     * today: the first customer pays late but pays (Nov periode 2 half paid, Des periode 1 two days late), the others near the due
     * date; Des periode 2 not yet due (one paid early). Jan periode 1 is not closed yet, so not invoiced.
     */
    private function invoices(Company $hl): void
    {
        // September's invoices (from the sheet, part-paid in October) were settled in November
        foreach (Invoice::where('period_id', Period::where('company_id', $hl->id)->where('code', '2026-09-P2')->value('id'))->withSum('payments', 'amount')->get() as $invoice) {
            if (($left = round($invoice->amount - $invoice->payments_sum_amount, 2)) > 0) {
                InvoicePayment::create(['invoice_id' => $invoice->id, 'date' => '2026-11-25', 'method' => 'transfer', 'note' => 'Lunas', 'amount' => $left]);
            }
        }
        foreach (self::closed($hl) as $code) {
            Invoice::generate(Period::where('company_id', $hl->id)->where('code', $code)->firstOrFail());
        }
        // period => per invoice (in customer order): [[date, share of the invoice, note], ...]
        $plan = [ // the first customer pays two to four weeks late but pays; the others near the due date
            '2026-10-P1' => [[['2026-11-12', 0.4, 'Cicilan ke-1'], ['2026-12-02', 0.6, 'Lunas']], [['2026-11-12', 1, 'Lunas']], [['2026-11-13', 1, 'Lunas']]],
            '2026-10-P2' => [[['2026-11-20', 0.25, 'Cicilan ke-1'], ['2026-12-18', 0.75, 'Lunas']], [['2026-11-28', 1, 'Lunas']], [['2026-12-01', 0.5, 'Cicilan ke-1'], ['2026-12-10', 0.5, 'Lunas']]],
            '2026-11-P1' => [[['2027-01-05', 1, 'Lunas']], [['2026-12-12', 1, 'Lunas']], [['2026-12-14', 0.6, 'Cicilan ke-1'], ['2027-01-08', 0.4, 'Lunas']]],
            '2026-11-P2' => [[['2027-01-08', 0.5, 'Cicilan ke-1']], [['2026-12-16', 1, 'Lunas']], [['2026-12-30', 1, 'Lunas']]],
            '2026-12-P1' => [[], [['2027-01-12', 1, 'Lunas']], [['2027-01-13', 1, 'Lunas']]],
            '2026-12-P2' => [[], [['2027-01-14', 1, 'Lunas']], []],
        ];
        foreach ($plan as $code => $invoices) {
            $list = Invoice::where('period_id', Period::where('company_id', $hl->id)->where('code', $code)->value('id'))->orderBy('id')->get();
            foreach ($list as $i => $invoice) {
                $left = $invoice->amount;
                foreach ($invoices[$i] ?? [] as [$date, $share, $note]) {
                    $amount = $note === 'Lunas' ? $left : round($invoice->amount * $share, -3);
                    InvoicePayment::create(['invoice_id' => $invoice->id, 'date' => $date, 'method' => 'transfer', 'note' => $note, 'amount' => $amount]);
                    $left -= $amount;
                }
            }
        }
    }

    /** The office staff on each company's payroll (monthly pay, posted in the month's last period): sample Karyawan K-01..K-07. */
    private function roster(Company $hl, Company $ws, Company $kt): void
    {
        $staff = Contact::where('is_staff', true)->pluck('id', 'code');
        foreach ([
            [$hl, 'K-01', 'Admin operasional', 4500000], [$hl, 'K-02', 'Checker pit', 3800000], [$hl, 'K-03', 'Checker pelabuhan', 3800000],
            [$ws, 'K-04', 'Admin bengkel', 4200000], [$ws, 'K-05', 'Kepala gudang', 3900000],
            [$kt, 'K-06', 'Juru masak', 3500000], [$kt, 'K-07', 'Pelayan', 3000000],
        ] as [$company, $code, $position, $pay]) {
            Employee::create(['company_id' => $company->id, 'contact_id' => $staff[$code], 'position' => $position, 'base_pay' => $pay]);
        }
    }

    /**
     * Each closed period as a business closes it, a couple of days after its end: driver slips and partner settlements (every
     * kantin kredit ticked, as the sheet did), mechanic commissions, payroll at a month's end, all marked paid; then the period
     * is closed in every company. Runs after every trip, job and sale, so each run nets what was open up to the period's end.
     */
    private function closeAll(Company $hl, Company $ws, Company $kt): void
    {
        $everyone = Contact::pluck('id')->all();
        $period = fn (Company $c, string $code) => Period::where('company_id', $c->id)->where('code', $code)->firstOrFail();
        foreach (self::closed($hl) as $code) {
            $p = $period($hl, $code);
            $end = Carbon::parse($p->ends_on->toDateString());
            $paid = fn (int $days) => BusinessTime::at($end->copy()->addDays($days)->toDateString().' 10:00');
            Slip::generate($p, $everyone);
            Slip::where('period_id', $p->id)->where('net', '>', 0)->update(['paid_at' => $paid(2)]);
            Settlement::generate($p, $everyone);
            Settlement::where('period_id', $p->id)->where('net', '>', 0)->update(['paid_at' => $paid(3)]);
            Commissions::post($period($ws, $code), $everyone);
            Commission::withoutGlobalScopes()->where('period_id', $period($ws, $code)->id)->where('net', '>', 0)->update(['paid_at' => $paid(2)]);
            foreach ([$hl, $ws, $kt] as $company) {
                $cp = $period($company, $code);
                if ($cp->paysSalary()) {
                    app()->instance(Company::CURRENT, $company); // Payroll reads the roster through the company scope, as on its page
                    Payroll::post($cp, [], $everyone);
                    app()->forgetInstance(Company::CURRENT);
                    PaySlip::withoutGlobalScopes()->where('period_id', $cp->id)->where('net', '>', 0)->update(['paid_at' => $paid(2)]); // the 1st is New Year
                }
                $cp->update(['closed_at' => $paid(3)]);
            }
        }
    }

    /**
     * What is owed to the Bengkel, settled as it would be: Hauling pays a month's bills on the 10th of the next month (the
     * sheet's September jobs too); an outside customer on credit pays the rest four weeks after the job.
     */
    private function settleWorkshop(Company $ws): void
    {
        foreach (WorkOrder::withoutGlobalScopes()->where('company_id', $ws->id)->whereNull('source')->where('payment', 'credit')->whereNotNull('out_at')->withSum('receipts', 'amount')->get() as $wo) {
            $left = round($wo->total - $wo->receipts_sum_amount, 2);
            $out = Carbon::parse(BusinessTime::day($wo->out_at, 'Y-m-d'));
            $date = $wo->contact_id ? $out->copy()->addDays(28) : $out->copy()->addMonthNoOverflow()->day(10);
            if ($left > 0 && $date->lt(self::TODAY)) {
                $wo->receipts()->create(['date' => $date->toDateString(), 'amount' => $left, 'note' => $wo->contact_id ? 'Lunas' : 'Lunas (transfer Hauling)']);
            }
        }
    }

    /** A year-end count in the Bengkel and the Kantin: most lines tally, a few short, one over. */
    private function opnames(Company $ws, Company $kt): void
    {
        foreach ([[$ws, 'Kepala gudang'], [$kt, 'Juru masak']] as [$company, $by]) {
            $date = '2026-12-31';
            $items = Item::where('company_id', $company->id)->where('kind', '!=', 'service')->orderBy('id')->get()->filter(fn (Item $i) => $i->onHand($date) >= 3)->take(12)->values();
            $opname = Opname::create(['company_id' => $company->id, 'date' => $date, 'counted_by' => $by, 'number' => Numbers::next(Opname::class, $company->id, 'OP', $date)]);
            foreach ($items as $i => $item) {
                $diff = $i === 3 ? -2 : ($i === 7 ? 1 : ($i % 5 === 0 ? -1 : 0));
                $opname->lines()->create(['item_id' => $item->id, 'counted_qty' => $item->onHand($date) + $diff, 'system_qty' => 0, 'diff' => 0]);
            }
            $opname->post();
        }
    }

    /** A few corrections by the people who use it, so Riwayat Perubahan has something to show: done signed in, then dated. */
    private function changes(Company $hl, Company $ws, Company $kt): void
    {
        $as = fn (string $email) => Auth::setUser(User::where('email', $email)->firstOrFail());
        $since = ChangeLog::max('id') ?? 0;
        $trips = Trip::withoutGlobalScopes()->where('company_id', $hl->id)->where('status', 'done')->whereNull('slip_id')->orderByDesc('date')->take(2)->get();
        $as('admin.hauling@armada.test');
        $trips[0]->update(['do_number' => $trips[0]->do_number.'A']); // a mistyped DO
        $as('hauling@armada.test');
        $trips[1]->update(['destination_kg' => $trips[1]->destination_kg - 120]); // the port's ticket, not the driver's note
        $as('bengkel@armada.test');
        $part = Item::where('company_id', $ws->id)->where('kind', 'part')->where('sell_price', '>', 0)->orderBy('id')->first();
        $part?->update(['sell_price' => round($part->sell_price * 1.05, -3)]);
        $as('kantin@armada.test');
        $food = Item::where('company_id', $kt->id)->where('sell_price', '>', 0)->orderBy('id')->first();
        $food?->update(['sell_price' => $food->sell_price + 1000]);
        $as('owner@armada.test');
        $route = Route::where('company_id', $hl->id)->orderBy('id')->first();
        $route?->update(['default_wage' => $route->default_wage + 5000]); // the new upah from the next Surat Tugas on
        Auth::forgetUser();
        foreach (ChangeLog::where('id', '>', $since)->orderBy('id')->get() as $n => $log) {
            $log->forceFill(['created_at' => BusinessTime::at(self::day(-1 - intdiv($n, 2)).sprintf(' %02d:%02d', 9 + $n, 10 * $n % 60))])->saveQuietly();
        }
    }

    private function rnd(): float
    {
        $x = sin(++$this->n * 78.233) * 43758.5453;

        return $x - floor($x);
    }
}
