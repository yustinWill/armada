<?php

namespace Tests\Feature\Workshop;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Hauling\Expense;
use App\Models\Hauling\Truck;
use App\Models\Item;
use App\Models\Period;
use App\Models\User;
use App\Models\Workshop\Opname;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Services\Stock;
use App\Services\Workshop\Commissions;
use App\Support\BusinessTime;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WorkOrderTest extends TestCase
{
    use RefreshDatabase;

    private Company $ws;

    private Item $part;

    private Item $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->ws = Company::create(['code' => 'WS', 'name' => 'Bengkel', 'short' => 'Bengkel']);
        $hl = Company::create(['code' => 'HL', 'name' => 'Hauling', 'short' => 'Hauling']);
        foreach (['AL 01', 'HRN 12'] as $code) {
            Truck::create(['company_id' => $hl->id, 'code' => $code]); // the hauling trucks internal vehicles are billed to
        }
        $this->part = Item::create(['company_id' => $this->ws->id, 'code' => 'BR-X', 'name' => 'Oli', 'kind' => 'part']);
        $this->service = Item::create(['company_id' => $this->ws->id, 'code' => 'SV-X', 'name' => 'Servis', 'kind' => 'service']);
        Stock::post($this->part, '2026-09-01', 10, 1000, 'opening');
        Stock::post($this->part, '2026-09-05', 10, 2000, 'purchase', 1);
    }

    private function order(array $attrs = [], ?Vehicle $vehicle = null): WorkOrder
    {
        $vehicle ??= Vehicle::updateOrCreate(['company_id' => $this->ws->id, 'code' => 'AL 01'], ['type' => 'internal']);

        return WorkOrder::create($attrs + [
            'company_id' => $this->ws->id, 'number' => 'WO-1', 'vehicle_id' => $vehicle->id, 'contact_id' => $vehicle->contact_id,
            'in_at' => BusinessTime::at('2026-09-06 08:00'), 'out_at' => BusinessTime::at('2026-09-06 16:00'), 'payment' => 'credit',
        ]);
    }

    private function mechanic(string $code): Contact
    {
        return Contact::create(['code' => $code, 'name' => "Mekanik {$code}", 'is_mechanic' => true]);
    }

    public function test_parts_leave_stock_at_the_moving_average_once_the_vehicle_is_out(): void
    {
        $wo = $this->order(['out_at' => null]);
        $wo->lines()->create(['item_id' => $this->part->id, 'qty' => 5, 'price' => 3000]);
        $wo->post();
        $this->assertSame(20.0, $this->part->onHand(), 'nothing leaves while the vehicle is in the workshop');

        $wo->update(['out_at' => BusinessTime::at('2026-09-06 16:00')]); // WITA wall clock
        $wo->post();
        $wo->post(); // re-posting replaces, never doubles

        $this->assertSame(15.0, $this->part->onHand());
        $this->assertSame(1500.0, $wo->lines()->first()->unit_cost);
        $this->assertSame(7500.0, $wo->fresh()->cost);
        $this->assertSame(15000.0, $wo->fresh()->total);
        $this->assertSame('2026-10-06', $wo->fresh()->due_on->toDateString(), 'credit is due 30 days after the out date');
    }

    public function test_the_mechanic_share_of_a_service_is_split_between_its_mechanics(): void
    {
        $period = Period::create(['company_id' => $this->ws->id, 'code' => 'P', 'name' => 'Sep periode 1', 'starts_on' => '2026-09-01', 'ends_on' => '2026-09-15']);
        [$a, $b] = [$this->mechanic('M-01'), $this->mechanic('M-02')];
        $wo = $this->order();
        $wo->lines()->create(['item_id' => $this->service->id, 'qty' => 1, 'price' => 1000000])->mechanics()->attach([$a->id, $b->id]);
        $wo->lines()->create(['item_id' => $this->service->id, 'qty' => 1, 'price' => 500000])->mechanics()->attach($a->id);
        $wo->post();
        Deduction::create(['company_id' => $this->ws->id, 'contact_id' => $a->id, 'date' => '2026-09-10', 'amount' => 100000, 'source' => 'kantin_sale']);

        $rows = Commissions::forPeriod($period);
        $this->assertEquals(600000, $rows[$a->id]['share']); // 60% × (1,000,000 ÷ 2 + 500,000)
        $this->assertEquals(300000, $rows[$b->id]['share']); // 60% × 1,000,000 ÷ 2
        $this->assertEquals(500000, $rows[$a->id]['net']);

        $this->assertSame(2, Commissions::post($period));
        $this->assertSame(0, Deduction::open()->count(), 'posting nets the mechanic\'s open potong');
        $this->assertSame(0, Commissions::post($period), 'a posted period is frozen');
        $this->assertTrue(Commissions::forPeriod($period)[$a->id]['posted']);
    }

    public function test_a_partner_truck_is_billed_to_hauling_never_potong_and_an_outside_customer_can_pay_potong(): void
    {
        $partner = Contact::create(['code' => 'MTR-A', 'name' => 'Mitra A', 'is_partner' => true]);
        $truck = Vehicle::updateOrCreate(['company_id' => $this->ws->id, 'code' => 'HRN 12'], ['type' => 'internal', 'contact_id' => $partner->id]);
        $wo = $this->order(['payment' => 'potong'], $truck); // even if someone picks potong
        $wo->lines()->create(['item_id' => $this->part->id, 'qty' => 2, 'price' => 3000]);
        $wo->post();

        $this->assertSame('partner', $wo->billing);
        $this->assertSame(0, Deduction::count(), 'the partner bears it through truck P&L in the settlement, not twice');
        $this->assertSame(6000.0, Expense::sole()->amount);
        $this->assertSame('HRN 12', Expense::sole()->truck->code);

        $driver = Contact::create(['code' => 'D-01', 'name' => 'Sopir', 'is_driver' => true]);
        $car = Vehicle::create(['company_id' => $this->ws->id, 'code' => 'KT 1 AB', 'type' => 'external', 'contact_id' => $driver->id]);
        $private = $this->order(['number' => 'WO-2', 'payment' => 'potong'], $car);
        $private->lines()->create(['item_id' => $this->part->id, 'qty' => 1, 'price' => 3000]);
        $private->post();
        $private->post();
        $this->assertSame(3000.0, Deduction::sole()->amount);
        $this->assertSame($driver->id, Deduction::sole()->contact_id);

        $private->update(['payment' => 'credit']);
        $private->post();
        $this->assertSame(0, Deduction::count(), 'switching away from potong drops the open row');
    }

    public function test_an_own_trucks_finished_job_is_its_hauling_expense_and_follows_edits(): void
    {
        $wo = $this->order(['out_at' => null]);
        $wo->lines()->create(['item_id' => $this->part->id, 'qty' => 1, 'price' => 5000]);
        $wo->post();
        $this->assertSame(0, Expense::count(), 'nothing is billed while the truck is in the workshop');

        $wo->update(['out_at' => BusinessTime::at('2026-09-06 16:00')]); // WITA wall clock
        $wo->post();
        $expense = Expense::sole();
        $this->assertSame(['workshop', 5000.0, '2026-09-06'], [$expense->kind, $expense->amount, $expense->date->toDateString()]);
        $this->assertSame($wo->id, $expense->work_order_id);

        $wo->lines()->create(['item_id' => $this->service->id, 'qty' => 1, 'price' => 20000]);
        $wo->post();
        $this->assertSame(25000.0, Expense::sole()->amount, 'an edit updates the same expense');

        $wo->update(['out_at' => null]);
        $wo->post();
        $this->assertSame(0, Expense::count(), 'reopened: the bill is withdrawn');
    }

    public function test_an_own_hauling_truck_is_billed_to_hauling(): void
    {
        $wo = $this->order();
        $this->assertSame('hauling', $wo->billing);
        $this->assertSame('[HL] Hauling', $wo->bill_to, 'the Hauling that runs the truck, by its name');
    }

    public function test_an_outside_vehicle_bills_its_owner_and_never_reads_as_hauling(): void
    {
        $owner = User::create(['name' => 'Owner', 'email' => 'o@test', 'password' => 'x', 'is_owner' => true]);
        $customer = Contact::create(['code' => 'CS-1', 'name' => 'Budi', 'is_customer' => true]);
        $save = fn (?int $contact) => $this->actingAs($owner)->post('/WS/work-order', [
            'vehicle_id' => Vehicle::firstOrCreate(['company_id' => $this->ws->id, 'code' => 'RTA '.($contact ?? 0)], ['type' => 'external', 'contact_id' => $contact])->id,
            'in_at' => '2026-09-06T08:00', 'payment' => 'credit',
        ]);

        $save($customer->id)->assertRedirect();
        $this->assertSame($customer->id, WorkOrder::sole()->contact_id);

        $save(null)->assertSessionHasErrors('contact_id');
        $this->assertSame(1, WorkOrder::count());
    }

    public function test_opname_posts_the_difference_at_the_average_cost(): void
    {
        $opname = Opname::create(['company_id' => $this->ws->id, 'number' => 'OP-1', 'date' => '2026-09-06']);
        $opname->lines()->create(['item_id' => $this->part->id, 'counted_qty' => 18, 'system_qty' => 0, 'diff' => 0]);
        $opname->post();

        $line = $opname->lines()->first();
        $this->assertSame(20.0, $line->system_qty);
        $this->assertSame(-2.0, $line->diff);
        $this->assertSame(1500.0, $line->unit_cost);
        $this->assertSame(18.0, $this->part->onHand());
        $this->assertSame(-3000.0, $opname->fresh()->value);
    }

    /**
     * Instants are UTC, business days are WITA (user, 2026-11-03): a job out at 06:00 WITA is 22:00 UTC the day before,
     * yet it belongs to its WITA day; a time typed in a form is the viewer's wall clock (the tz cookie).
     */
    public function test_a_job_out_early_morning_keeps_its_wita_day_and_form_times_follow_the_viewer(): void
    {
        $wo = $this->order(['in_at' => BusinessTime::at('2026-09-07 05:00'), 'out_at' => BusinessTime::at('2026-09-07 06:00')]);
        $this->assertSame('2026-09-06 22:00', $wo->out_at->format('Y-m-d H:i'), 'kept as UTC');
        $this->assertSame('2026-09-07', $wo->date->toDateString(), 'its day is the WITA day');

        $this->app['request']->cookies->set('tz', 'Asia/Jakarta');
        $this->assertSame('2026-09-07 01:00', BusinessTime::fromClient('2026-09-07T08:00')->format('Y-m-d H:i'), '08:00 WIB is 01:00 UTC');
        $this->assertSame('2026-09-07T05:00', BusinessTime::toClient($wo->out_at), 'shown back to a WIB viewer as 05:00');
    }
}
