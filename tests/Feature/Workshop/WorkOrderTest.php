<?php

namespace Tests\Feature\Workshop;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Item;
use App\Models\Period;
use App\Models\Workshop\Opname;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Services\Stock;
use App\Services\Workshop\Commissions;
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
        $this->part = Item::create(['company_id' => $this->ws->id, 'code' => 'BR-X', 'name' => 'Oli', 'kind' => 'part']);
        $this->service = Item::create(['company_id' => $this->ws->id, 'code' => 'SV-X', 'name' => 'Servis', 'kind' => 'service']);
        Stock::post($this->part, '2026-09-01', 10, 1000, 'opening');
        Stock::post($this->part, '2026-09-05', 10, 2000, 'purchase', 1);
    }

    private function order(array $attrs = [], ?Vehicle $vehicle = null): WorkOrder
    {
        $vehicle ??= Vehicle::create(['company_id' => $this->ws->id, 'code' => 'AL 01', 'type' => 'internal']);

        return WorkOrder::create($attrs + [
            'company_id' => $this->ws->id, 'number' => 'WO-1', 'vehicle_id' => $vehicle->id, 'contact_id' => $vehicle->contact_id,
            'in_at' => '2026-09-06 08:00', 'out_at' => '2026-09-06 16:00', 'payment' => 'credit',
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

        $wo->update(['out_at' => '2026-09-06 16:00']);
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

    public function test_a_potong_job_writes_one_deduction_against_the_partner(): void
    {
        $partner = Contact::create(['code' => 'MTR-A', 'name' => 'Mitra A', 'is_partner' => true]);
        $truck = Vehicle::create(['company_id' => $this->ws->id, 'code' => 'HRN 12', 'type' => 'internal', 'contact_id' => $partner->id]);
        $wo = $this->order(['payment' => 'potong'], $truck);
        $wo->lines()->create(['item_id' => $this->part->id, 'qty' => 2, 'price' => 3000]);
        $wo->post();
        $wo->post();

        $this->assertSame('partner', $wo->billing);
        $d = Deduction::sole();
        $this->assertSame($partner->id, $d->contact_id);
        $this->assertSame($this->ws->id, $d->company_id);
        $this->assertSame(6000.0, $d->amount);
        $this->assertNull($wo->fresh()->due_on);

        $wo->update(['payment' => 'credit']);
        $wo->post();
        $this->assertSame(0, Deduction::count(), 'switching away from potong drops the open row');
    }

    public function test_an_own_hauling_truck_is_billed_to_hauling(): void
    {
        $wo = $this->order();
        $this->assertSame('hauling', $wo->billing);
        $this->assertSame(Vehicle::HAULING, $wo->bill_to);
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
}
