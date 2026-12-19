<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Workshop\MechanicRecap;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Services\Numbers;
use App\Services\Workshop\Commissions;
use App\Support\BusinessTime;
use Illuminate\Database\Seeder;

/**
 * Bengkel WSTA: vehicles, the sample's finished work orders (workshop.lines, 24–30 Sep), four jobs still in the
 * workshop, a few instalments, and the Lark recap (workshop.mechanicAgg) for the part of Sep periode 2 before the lines.
 */
class WorkshopSeeder extends Seeder
{
    /** From the static mock's local.js (MOCK-ONLY there too): jobs in the workshop now (minutes since in), and instalments received. */
    private const OPEN = [
        ['SEM 181', 'D-06', 300, 'Rem bunyi, angin bocor', ['M-01']],
        ['AL 11', 'D-11', 170, 'Lampu kabin mati, cek aki', ['M-02']],
        ['KT 8812 AB', null, 95, 'Ganti oli + filter', []],
        ['AL 03', 'D-09', 40, 'Spring belakang patah', []],
    ];

    private const PAID = [
        'TA-26139' => [['2026-10-05', 3385000]],
        'TA-26144' => [['2026-10-10', 1000000]],
        'TA-26156' => [['2026-10-12', 4000000], ['2026-10-26', 2000000]],
    ];

    public function run(): void
    {
        $D = BaseSeeder::sample();
        $W = $D['workshop'];
        $ws = Company::where('code', Company::WORKSHOP)->first();
        $contacts = Contact::pluck('id', 'code');
        $ws->belongsToMany(Contact::class, 'workshop_mechanics')->syncWithoutDetaching(Contact::role('mechanic')->pluck('id')); // the sample's mechanics work at WS
        $byName = Contact::where('is_partner', true)->orWhere('is_customer', true)->pluck('id', 'name');
        $partners = collect($D['hauling']['trucks'])->mapWithKeys(fn ($t) => [$t[0] => $t[2]]);
        $drivers = collect($D['hauling']['trips'])->reverse()->mapWithKeys(fn ($t) => [$t[1] => $t[2]]); // first trip's driver wins

        $vehicles = collect(BaseSeeder::rows($W['vehicleCols'], $W['vehicles']))->mapWithKeys(fn ($v) => [$v['code'] => Vehicle::updateOrCreate(['company_id' => $ws->id, 'code' => $v['code']], [ // the fleet's are already made by Truck::booted
            'type' => array_search($v['type'], Vehicle::TYPES, true),
            'contact_id' => $v['type'] === 'Internal' ? ($byName[$partners[$v['code']] ?? ''] ?? null) : $byName[$v['owner']],
        ])]);
        $items = Item::where('company_id', $ws->id)->pluck('id', 'code');
        $pay = ['c' => 'cash', 'h' => 'credit', 'p' => 'potong'];

        $orders = collect(BaseSeeder::rows($W['lineCols'], $W['lines']))->groupBy('invoice')
            ->sortBy(fn ($lines) => $lines->max('outDate').$lines->first()['invoice']);
        foreach ($orders as $invoice => $lines) {
            $v = $vehicles[$lines->first()['vehicle']];
            $mechanics = fn ($l) => collect(explode('+', (string) $l['mechanics']))->filter()->map(fn ($m) => $contacts[$m]);
            $wo = WorkOrder::create([
                'company_id' => $ws->id, 'number' => $invoice, 'vehicle_id' => $v->id, 'contact_id' => $v->type === 'internal' ? null : $v->contact_id,
                'driver_id' => $contacts[$drivers[$v->code] ?? ''] ?? null,
                'in_at' => BusinessTime::at($lines->min('inDate').' 08:00'), 'out_at' => BusinessTime::at($lines->max('outDate').' 16:00'),
                'payment' => $v->type === 'internal' ? 'credit' : $pay[$lines->first()['pay']], // hauling trucks bill Hauling
            ]);
            $wo->mechanics()->attach($lines->flatMap($mechanics)->unique()->values());
            foreach ($lines as $l) {
                $wo->lines()->create(['item_id' => $items[$l['itemCode']], 'qty' => $l['qty'], 'price' => $l['price']])
                    ->mechanics()->attach($mechanics($l)->all());
            }
            $wo->post();
            foreach (self::PAID[$invoice] ?? [] as [$date, $amount]) {
                $wo->receipts()->create(['date' => $date, 'amount' => $amount, 'note' => 'Cicilan']);
            }
        }

        foreach (self::OPEN as [$plate, $driver, $minutesAgo, $complaint, $mechs]) {
            $wo = WorkOrder::create([
                'company_id' => $ws->id, 'number' => Numbers::next(WorkOrder::class, $ws->id, 'WO'), 'vehicle_id' => $vehicles[$plate]->id,
                'contact_id' => $vehicles[$plate]->type === 'internal' ? null : $vehicles[$plate]->contact_id, 'driver_id' => $driver ? $contacts[$driver] : null,
                'in_at' => now()->subMinutes($minutesAgo)->startOfMinute(), 'complaint' => $complaint,
                'payment' => 'credit',
            ]);
            $wo->mechanics()->attach(collect($mechs)->map(fn ($m) => $contacts[$m]));
        }

        $this->recaps($ws, $W, $contacts);
    }

    /** The Lark recap covers the whole period; keep only what the seeded work orders don't already count. */
    private function recaps(Company $ws, array $W, $contacts): void
    {
        $period = $ws->periods()->where('code', '2026-09-P2')->first();
        $counted = Commissions::forPeriod($period);
        foreach (BaseSeeder::rows($W['mechanicAggCols'], $W['mechanicAgg']) as $a) {
            $c = $counted[$contacts[$a['code']]];
            MechanicRecap::create([
                'period_id' => $period->id, 'contact_id' => $contacts[$a['code']], 'note' => 'Rekap sheet Lark 13–23 Sep',
                'service_lines' => $a['serviceLines'] - $c['service_lines'],
                'days_worked' => max(0, $a['daysWorked'] - $c['days']),
                'share' => $a['feeShare'] - $c['share'],
            ]);
        }
    }
}
