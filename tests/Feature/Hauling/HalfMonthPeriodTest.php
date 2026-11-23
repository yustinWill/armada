<?php

namespace Tests\Feature\Hauling;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Settlement;
use App\Models\Period;
use App\Models\Shared\Employee;
use App\Services\Hauling\TruckProfit;
use App\Services\Payroll;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Periods are 1–14 and 15–end (user, 2026-11-24): monthly leasing and DP charge half each, salaries post at month end. */
class HalfMonthPeriodTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    public function test_a_half_month_charges_half_the_monthly_leasing_and_dp_and_pays_no_salary(): void
    {
        $this->world();
        app()->instance(Company::CURRENT, $this->hl);
        $c = ['company_id' => $this->hl->id];
        $first = Period::create($c + ['code' => 'N1', 'name' => 'Nov periode 1', 'starts_on' => '2026-11-01', 'ends_on' => '2026-11-14']);
        $second = Period::create($c + ['code' => 'N2', 'name' => 'Nov periode 2', 'starts_on' => '2026-11-15', 'ends_on' => '2026-11-30']);
        $this->assertSame([0.5, 0.5, 1.0], [$first->monthShare(), $second->monthShare(), $this->sep->monthShare()]);

        // T1 leases 1.000.000 a month
        $this->assertSame(500000.0, TruckProfit::forPeriod($first)[$this->own->id]['leasing']);
        $this->assertSame(1000000.0, TruckProfit::forPeriod($this->sep)[$this->own->id]['leasing'], 'a whole-month period charges it all');
        $this->assertSame(1000000.0, TruckProfit::forRange($this->hl->id, '2026-11-01', '2026-11-30')[$this->own->id]['leasing'], 'two halves make the month');

        // T2's DP: 500.000 a month, 300.000 left
        $this->trip($this->partnerTruck, '2026-11-03');
        Settlement::generate($first);
        $this->assertSame(250000.0, Settlement::sole()->dp);
        $this->assertSame(50000.0, $this->partnerTruck->fresh()->dp_left);

        $staff = Contact::create(['code' => 'K1', 'name' => 'Admin']);
        Employee::create($c + ['contact_id' => $staff->id, 'base_pay' => 4000000]);
        $this->assertCount(0, Payroll::forPeriod($first), 'no salary in 1–14');
        $this->assertSame(0.0, Payroll::cost($first)['total']);
        $this->assertSame(4000000.0, Payroll::forPeriod($second)->sole()['base']);
    }

    public function test_tambah_periode_starts_on_the_next_half(): void
    {
        $this->world();
        $c = ['company_id' => $this->hl->id];
        $first = Period::create($c + ['code' => 'N1', 'name' => 'Nov periode 1', 'starts_on' => '2026-11-01', 'ends_on' => '2026-11-14']);
        $this->assertSame(['code' => '2026-11-P2', 'name' => 'Nov periode 2', 'starts_on' => '2026-11-15', 'ends_on' => '2026-11-30'], Period::nextHalf($first));
        $second = Period::create($c + Period::nextHalf($first));
        $this->assertSame(['code' => '2026-12-P1', 'name' => 'Des periode 1', 'starts_on' => '2026-12-01', 'ends_on' => '2026-12-14'], Period::nextHalf($second));
    }
}
