<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\InvoicePayment;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Item;
use App\Models\Kantin\DayTotal;
use App\Models\Kantin\Sale;
use App\Models\Period;
use App\Models\Purchase;
use App\Models\PurchasePayment;
use App\Models\Shared\OperatingCost;
use App\Models\User;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Services\Numbers;
use App\Support\BusinessTime;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

/**
 * MOCKED, not Lark's: the rest of Okt periode 2 (the sample's trips stop on 27 Oct), all of Nov periode 1 and Nov periode 2 up to
 * yesterday (27 Nov is the app's "today"; the period is still running), so the dashboards have a current period. Hauling replays each truck's own pattern of 15–27 Okt (active days, rit per day, driver, route, tonnes),
 * Bengkel and Kantin (which the sample has nothing of after September) replay September's work orders and cashier sales
 * from 15 Okt. Deterministic: the same database every time.
 */
class TailSeeder extends Seeder
{
    private const TRIPS = ['2026-10-28', '2026-11-26']; // up to yesterday: today's Surat Tugas are still on the road

    private const SHOP = ['2026-10-15', '2026-11-25'];

    private int $n = 1000;

    public function run(): void
    {
        $hl = Company::where('code', Company::HAULING)->firstOrFail();
        $ws = Company::where('code', Company::WORKSHOP)->firstOrFail();
        $kt = Company::where('code', Company::KANTIN)->firstOrFail();

        $this->restock($ws, WorkOrder::withoutGlobalScopes()->where('company_id', $ws->id)->where('number', 'like', 'TA-%')->with('lines')->get()->flatMap->lines, 0.9);
        $this->settleSeptember($ws);
        $this->restock($kt, Sale::withoutGlobalScopes()->where('company_id', $kt->id)->with('lines')->get()->flatMap->lines, 0.6);
        $stays = $this->workshop($ws);
        $this->hauling($hl, $stays);
        $this->kantin($kt);
        $this->costs($ws, $kt);
        $this->invoices($hl);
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
        $paid = $workshop ? [0 => [27, 1.0], 1 => [29, 0.6]] : [0 => [13, 1.0], 1 => [14, 1.0], 3 => [14, 1.0]];
        $busy = [1.0, 1.15, 0.95, 1.2, 1.05, 1.1]; // no two weeks buy the same: a busier week, a quiet one, and each part a little different

        foreach (['2026-10-15', '2026-10-22', '2026-10-29', '2026-11-05', '2026-11-12', '2026-11-19'] as $w => $date) {
            $credit = $w % 3 !== 2;
            $purchase = Purchase::create(['company_id' => $company->id, 'number' => Numbers::next(Purchase::class, $company->id, 'PB', $date),
                'supplier_invoice' => 'INV-'.str_replace('-', '', substr($date, 2)).'-'.$company->id, 'date' => $date,
                'contact_id' => $suppliers[$w % $suppliers->count()], 'payment' => $credit ? 'credit' : 'cash',
                'due_on' => $credit ? Carbon::parse($date)->addDays($terms)->toDateString() : null]);
            foreach ($week as $itemId => $qty) {
                $jitter = 1 + ((crc32("{$itemId}-{$w}") % 21) - 10) / 100; // ±10 %, the same every seed
                $purchase->lines()->create(['item_id' => $itemId, 'qty' => max(1, (int) ceil($qty * $busy[$w] * $jitter)), 'price' => $items[$itemId]->buy_price]);
            }
            $purchase->post();
            if ($credit && isset($paid[$w])) {
                [$after, $share] = $paid[$w];
                PurchasePayment::create(['purchase_id' => $purchase->id, 'date' => Carbon::parse($date)->addDays($after)->toDateString(),
                    'amount' => $share < 1 ? round($purchase->fresh()->total * $share, -3) : $purchase->fresh()->total, 'note' => $share < 1 ? 'Cicilan' : 'Lunas']);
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
            'PB-2609-0005' => [['2026-11-05', null]], 'PB-2609-0007' => [['2026-10-21', 30000000], ['2026-11-05', 10000000]]];
        foreach (Purchase::withoutGlobalScopes()->where('company_id', $ws->id)->whereIn('number', array_keys($pay))->get() as $purchase) {
            foreach ($pay[$purchase->number] as [$date, $amount]) {
                PurchasePayment::create(['purchase_id' => $purchase->id, 'date' => $date, 'amount' => $amount ?? $purchase->total, 'note' => $amount ? 'Cicilan' : 'Lunas']);
            }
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

        $made = [];
        for ($d = Carbon::parse(self::TRIPS[0]); $d->lte(self::TRIPS[1]); $d->addDay()) {
            $date = $d->toDateString();
            foreach ($profile as $truckId => $p) {
                if (isset($stays[$code[$truckId]][$date]) || $this->rnd() > min(0.95, $p['ratio'] * ($d->isSunday() ? 0.5 : 1.2))) {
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
            if ($date >= '2026-11-23' || ($over && $date >= '2026-11-18')) {
                continue;
            }
            $over ? $claim->deductExcess($setting) : $claim->approve();
            $claim->update(['decided_at' => $first->date->copy()->addDay()->setTime(9, 0)->shiftTimezone($zone)->utc(), 'decided_by' => $kepala]);
        }

        // a month on, the sample's own pending claims and its three Surat Tugas of 27 Okt have long been dealt with
        foreach (FuelClaim::withoutGlobalScopes()->where('company_id', $hl->id)->where('status', 'pending')->where('date', '<', '2026-11-18')->get() as $claim) {
            $claim->isOver($setting) ? $claim->deductExcess($setting) : $claim->approve();
            $claim->update(['decided_at' => $claim->date->copy()->addDays(2)->setTime(9, 0)->shiftTimezone($zone)->utc(), 'decided_by' => $kepala]);
        }
        foreach (Trip::withoutGlobalScopes()->where('company_id', $hl->id)->where('status', 'open')->get() as $trip) {
            $trip->update(['destination_kg' => $profile[$trip->truck_id]['kg'], 'pit_kg' => round($profile[$trip->truck_id]['kg'] * 1.004, -1), 'arrived_by' => $admin,
                'arrived_at' => $trip->date->copy()->addDay()->setTime(10, 0)->shiftTimezone($zone)->utc()]);
        }
        // today's: the Surat Tugas that left this morning
        foreach ($profile->take(3) as $truckId => $p) {
            Trip::issue(['date' => '2026-11-27', 'truck_id' => $truckId, 'driver_id' => $p['drivers'][0], 'route_id' => $p['routes'][0]['route'],
                'customer_id' => $p['routes'][0]['customer'], 'do_number' => (string) (9900 + $truckId), 'departed_by' => $admin])
                ->forceFill(['created_at' => BusinessTime::at('2026-11-27 06:30')])->saveQuietly();
        }

        $trucks = Truck::where('company_id', $hl->id)->pluck('id', 'code');
        foreach ([
            ['2026-10-29', 'AL 07', 'toll', 85000, 'Tol Samarinda–Bontang'], ['2026-10-31', 'AL 10', 'parking', 20000, 'Parkir pelabuhan'],
            ['2026-11-03', 'HRN 12', 'tire', 1950000, 'Ban belakang aus'], ['2026-11-05', 'AL 11', 'fine', 250000, 'Muatan lebih'],
            ['2026-11-07', 'BR 02', 'tire', 80000, 'Tambal ban'], ['2026-11-10', 'AL 03', 'tow', 1200000, 'Mogok, derek ke WSTA'],
            ['2026-11-12', 'AL 81', 'toll', 85000, null],
            ['2026-11-17', 'AL 10', 'parking', 20000, 'Parkir pelabuhan'], ['2026-11-20', 'BR 02', 'tire', 2100000, 'Ganti ban depan'],
            ['2026-11-24', 'AL 08', 'toll', 85000, null],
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
        $stays = [];
        $k = 0;

        for ($d = Carbon::parse(self::SHOP[0]); $d->lte(self::SHOP[1]); $d->addDay()) {
            $orders = $d->isSunday() ? (int) ($this->rnd() < 0.2) : 1 + (int) ($this->rnd() < 0.7);
            for ($j = 0; $j < $orders; $j++) {
                $k++;
                $date = $d->toDateString();
                $external = $k % 5 === 0;
                $long = ! $external && $k % 13 === 0;
                $t = $external ? $cheap[$k % $cheap->count()] : ($long ? $heavy[$k % $heavy->count()] : $templates[$k % $templates->count()]);
                $vehicle = $external ? $outside[$k % $outside->count()] : $t->vehicle;
                $r = $this->rnd();
                $nights = $long ? 4 + ($k % 3) : ($external ? 0 : ($r < 0.6 ? 0 : ($r < 0.8 ? 1 : ($r < 0.92 ? 2 : 3))));
                $payment = $external ? ($k % 2 ? 'cash' : 'credit') : 'credit';
                $wo = WorkOrder::create([
                    'company_id' => $ws->id, 'number' => Numbers::next(WorkOrder::class, $ws->id, 'WO', $date), 'vehicle_id' => $vehicle->id,
                    'contact_id' => $external ? $vehicle->contact_id : null, 'driver_id' => $external ? null : $t->driver_id,
                    'in_at' => BusinessTime::at("$date 08:00"), 'out_at' => BusinessTime::at($d->copy()->addDays($nights)->toDateString().' 16:00'),
                    'payment' => $payment,
                ]);
                $wo->mechanics()->attach($t->mechanics->pluck('id'));
                foreach ($t->lines as $l) {
                    $wo->lines()->create(['item_id' => $l->item_id, 'qty' => $l->qty, 'price' => $l->price])->mechanics()->attach($l->mechanics->pluck('id'));
                }
                $wo->post();
                if ($external && $payment === 'credit' && $date < '2026-11-05') {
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

        for ($d = Carbon::parse(self::SHOP[0]); $d->lte(self::SHOP[1]); $d->addDay()) {
            if ($d->isSunday()) {
                continue;
            }
            $date = $d->toDateString();
            $f = 0.75 + 0.5 * $this->rnd();
            DayTotal::create(['company_id' => $kt->id, 'date' => $date, 'sales_count' => (int) round($day->n * $f), 'amount' => round($day->amount * $f, -2),
                'hpp' => round($day->hpp * $f, -2), 'note' => 'Rekap harian (contoh)']);
            for ($i = 0, $notes = 2 + (int) ($this->rnd() * 2); $i < $notes; $i++) {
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
        ] as [$company, $date, $kind, $amount, $note]) {
            OperatingCost::record(['date' => $date, 'kind' => $kind, 'amount' => $amount, 'note' => $note], $company->id);
        }
    }

    /** Okt and Nov periode 1 invoiced at each period's end (due 30 days on): Okt periode 1 is late today, the rest not yet. */
    private function invoices(Company $hl): void
    {
        foreach (['2026-10-P1', '2026-10-P2', '2026-11-P1'] as $code) {
            Invoice::generate(Period::where('company_id', $hl->id)->where('code', $code)->firstOrFail());
        }
        // every state in view: one Okt periode 1 invoice part-paid and late, one settled; one of Okt periode 2 part-paid and not yet due, the rest unpaid; Nov periode 2 is still running, so not invoiced
        $first = fn (string $code) => Invoice::where('period_id', Period::where('company_id', $hl->id)->where('code', $code)->value('id'))->orderBy('id')->get();
        foreach ($first('2026-10-P1') as $i => $invoice) {
            InvoicePayment::create(['invoice_id' => $invoice->id, 'date' => '2026-11-12', 'method' => 'transfer', 'note' => $i ? 'Lunas' : 'Cicilan ke-1',
                'amount' => $i ? $invoice->amount : round($invoice->amount * 0.4, -3)]);
        }
        if ($invoice = $first('2026-10-P2')->first()) {
            InvoicePayment::create(['invoice_id' => $invoice->id, 'date' => '2026-11-20', 'method' => 'transfer', 'note' => 'Cicilan ke-1', 'amount' => round($invoice->amount * 0.25, -3)]);
        }
    }

    private function rnd(): float
    {
        $x = sin(++$this->n * 78.233) * 43758.5453;

        return $x - floor($x);
    }
}
