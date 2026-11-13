<?php

namespace Tests\Feature\Hauling;

use App\Models\Company;
use App\Models\Deduction;
use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\InvoicePayment;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Settlement;
use App\Models\Hauling\Slip;
use App\Services\Hauling\FuelStandards;
use App\Services\Hauling\TruckProfit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Arr;
use Tests\TestCase;

class PeriodCloseTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    private function claim(int $truckId, string $date, float $port, array $trips): FuelClaim
    {
        $claim = FuelClaim::create(['company_id' => $this->hl->id, 'number' => 'KS-'.uniqid(), 'date' => $date, 'truck_id' => $truckId,
            'driver_id' => $this->driver->id, 'port_liters' => $port, 'port_price' => 10000]);
        $claim->syncTrips(array_map(fn ($t) => $t->id, $trips));

        return $claim->fresh();
    }

    public function test_fuel_claim_variance_and_the_deducted_excess(): void
    {
        $this->world();
        $a = $this->trip($this->own, '2026-09-10');
        $b = $this->trip($this->own, '2026-09-10');
        $claim = $this->claim($this->own->id, '2026-09-10', 130, [$a, $b]); // standard 100 L

        $this->assertSame(100.0, $claim->standard_liters);
        $this->assertSame(1300000.0, $claim->amount);
        $this->assertEqualsWithDelta(0.3, $claim->variance(), 1e-9);
        $s = Setting::for($this->hl->id); // 10%, no litres
        $this->assertTrue($claim->isOver($s));
        $this->assertSame(200000.0, $claim->excessAmount($s)); // 130 − 110 L, at 10.000

        // litres per ritase: the larger of the two counts (user, 2026-11-13)
        $s->fuel_tolerance_liters = 12; // 2 ritase × 12 = 24 L > 10 L
        $this->assertSame(60000.0, $claim->excessAmount($s)); // 130 − 124 L
        $this->assertSame(1, FuelClaim::whereRaw('(port_liters + wsta_liters) > standard_liters + '.$s->fuelAllowanceSql()[0], $s->fuelAllowanceSql()[1])->count(), 'the list filter agrees');
        $s->fuel_tolerance_liters = 16; // 32 L: 130 is within 132
        $this->assertFalse($claim->isOver($s));
        $this->assertSame(0, FuelClaim::whereRaw('(port_liters + wsta_liters) > standard_liters + '.$s->fuelAllowanceSql()[0], $s->fuelAllowanceSql()[1])->count());
        $s->fuel_tolerance_liters = 3; // 6 L < 10%: the percent wins
        $this->assertSame(200000.0, $claim->excessAmount($s));

        $s->fuel_tolerance_liters = 0;
        $claim->deductExcess($s);
        $this->assertSame('deducted', $claim->status);
        $this->assertSame(200000.0, Deduction::sole()->amount);
        $this->assertSame($this->driver->id, Deduction::sole()->contact_id);
    }

    public function test_calibration_sets_the_route_standard_to_the_liters_trips_actually_used(): void
    {
        $this->world();
        $this->claim($this->own->id, '2026-09-10', 60, [$this->trip($this->own, '2026-09-10')]);
        $this->claim($this->own->id, '2026-09-11', 110, [$this->trip($this->own, '2026-09-11'), $this->trip($this->own, '2026-09-11')]);
        $issued = $this->trip($this->own, '2026-09-12'); // no claim: not counted

        $changes = FuelStandards::calibrate($this->hl->id, '2026-09-01', '2026-09-30');

        $this->assertSame(['old' => 50.0, 'new' => 57.0, 'trips' => 3], Arr::only($changes['R1'], ['old', 'new', 'trips'])); // (60 + 110) / 3
        $this->assertSame(57.0, $this->route->fresh()->standard_liters);
        $this->assertSame(50.0, $issued->fresh()->standard_liters); // history keeps its standard
    }

    public function test_truck_profit_and_the_slip_net_wages_advances_and_every_open_potong(): void
    {
        $this->world();
        $t1 = $this->trip($this->own, '2026-09-01');
        $t2 = $this->trip($this->own, '2026-09-30');
        $this->trip($this->own, '2026-10-01'); // next period: not on this slip
        $this->claim($this->own->id, '2026-09-30', 100, [$t1, $t2]);
        Expense::create(['company_id' => $this->hl->id, 'number' => 'BL-1', 'date' => '2026-09-15', 'truck_id' => $this->own->id, 'kind' => 'workshop', 'amount' => 500000]);
        Expense::create(['company_id' => $this->hl->id, 'number' => 'BL-2', 'date' => '2026-09-15', 'truck_id' => $this->own->id, 'kind' => 'toll', 'amount' => 50000]);

        $row = TruckProfit::forPeriod($this->sep)[$this->own->id];
        $this->assertSame(2, $row['trips']); // both period ends count
        $this->assertSame(4000000.0, $row['income']);
        $this->assertSame(4000000.0 - 300000 - 1000000 - 500000 - 50000 - 1000000, $row['profit']);
        $this->assertSame(2 / 30, $row['occupancy']);

        // a canteen potong in another company is netted too
        $kt = Company::create(['code' => Company::KANTIN, 'name' => 'Kantin', 'short' => 'Kantin']);
        Deduction::create(['company_id' => $kt->id, 'contact_id' => $this->driver->id, 'date' => '2026-09-20', 'amount' => 45000, 'source' => 'kantin_sale']);

        $this->assertSame(1, Slip::generate($this->sep));
        $slip = Slip::sole();
        $this->assertSame(2, $slip->trip_count);
        $this->assertSame(300000.0 - 60000 - 45000, $slip->net);
        $this->assertNotNull(Deduction::sole()->settled_at);
        $this->assertSame(0, Slip::generate($this->sep)); // nothing new
    }

    public function test_deductions_beyond_the_pay_carry_to_the_drivers_next_slip(): void
    {
        $this->world();
        $this->trip($this->own, '2026-09-10'); // wage 150.000
        Deduction::create(['company_id' => $this->hl->id, 'contact_id' => $this->driver->id, 'date' => '2026-09-12', 'amount' => 400000, 'source' => 'kantin_sale']);
        Slip::generate($this->sep);
        $sep = Slip::where('period_id', $this->sep->id)->sole();
        $pay = $sep->wages - $sep->advances;

        $this->assertSame(0.0, $sep->net, 'a slip never goes below zero');
        $this->assertEqualsWithDelta($pay, $sep->deductions, 0.001, 'it takes what the pay covers');
        $carried = Deduction::open()->where('source', 'slip')->sole();
        $this->assertEqualsWithDelta(400000 - $pay, $carried->amount, 0.001);

        $this->trip($this->own, '2026-10-05');
        Slip::generate($this->oct);
        $oct = Slip::where('period_id', $this->oct->id)->sole();
        $this->assertNotNull($carried->fresh()->settled_at, 'the next slip takes the carried rest');
        $this->assertEqualsWithDelta($oct->wages - $oct->advances, $oct->deductions, 0.001);
        $this->assertEqualsWithDelta(400000 - $pay - $oct->deductions, Deduction::open()->where('source', 'slip')->sole()->amount, 0.001, 'and carries on what it cannot cover');
    }

    public function test_a_partner_settlement_carries_last_periods_loss_and_takes_the_dp_instalment(): void
    {
        $this->world();
        $this->trip($this->partnerTruck, '2026-09-10');                  // income 2.000.000, wage 100.000
        Expense::create(['company_id' => $this->hl->id, 'number' => 'BL-1', 'date' => '2026-09-12', 'truck_id' => $this->partnerTruck->id, 'kind' => 'workshop', 'amount' => 3000000]);
        Settlement::generate($this->sep);
        $sep = Settlement::sole();
        $this->assertSame(-1100000.0, $sep->profit);
        $this->assertSame(-1100000.0 - 300000, $sep->net); // the DP instalment is capped at what is left

        $this->trip($this->partnerTruck, '2026-10-10');
        Settlement::generate($this->oct);
        $oct = Settlement::where('period_id', $this->oct->id)->sole();
        $this->assertSame(-1400000.0, $oct->carried_loss);
        $this->assertSame(0.0, $oct->dp);                     // the DP was paid off last period
        $this->assertSame(1900000.0 - 1400000, $oct->net);
    }

    public function test_invoices_bill_each_customer_once_and_track_instalments(): void
    {
        $this->world();
        $this->trip($this->own, '2026-09-10');
        $this->trip($this->partnerTruck, '2026-09-11');
        $this->assertSame(1, Invoice::generate($this->sep));
        $this->assertSame(0, Invoice::generate($this->sep));

        $invoice = Invoice::sole();
        $this->assertSame(4000000.0, $invoice->amount);
        $this->assertSame('2026-10-30', $invoice->due_on->toDateString());
        InvoicePayment::create(['invoice_id' => $invoice->id, 'date' => '2026-10-05', 'method' => 'offset', 'amount' => 1000000]);
        $this->assertSame(3000000.0, $invoice->balance());
        $this->assertSame('Sebagian', $invoice->status());
    }
}
