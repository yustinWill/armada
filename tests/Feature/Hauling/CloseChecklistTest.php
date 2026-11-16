<?php

namespace Tests\Feature\Hauling;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\Settlement;
use App\Models\Hauling\Slip;
use App\Models\Hauling\Trip;
use App\Models\Shared\Employee;
use App\Services\Payroll;
use App\Services\PeriodClose;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The lock dialog's close checklist (user, 2026-11-16). */
class CloseChecklistTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    public function test_it_lists_what_a_lock_would_block_then_what_moving_it_back_leaves_stale(): void
    {
        $this->world();
        app()->instance(Company::CURRENT, $this->hl);
        $this->trip($this->own, '2026-09-10');
        $open = Trip::issue(['date' => '2026-09-12', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'route_id' => $this->route->id, 'customer_id' => $this->customer->id]);
        $staff = Contact::create(['code' => 'K1', 'name' => 'Admin']);
        Employee::create(['company_id' => $this->hl->id, 'contact_id' => $staff->id, 'base_pay' => 2000000]);

        $this->assertSame([
            ['period' => 'Sep', 'label' => 'Surat Tugas belum selesai', 'names' => [$open->number], 'route' => 'hauling.trips.index'],
            ['period' => 'Sep', 'label' => 'Slip sopir', 'names' => ['[D1] Sopir'], 'route' => 'hauling.slips.index'],
            ['period' => 'Sep', 'label' => 'Settlement mitra', 'names' => ['[M1] Mitra'], 'route' => 'hauling.settlements.index'],
            ['period' => 'Sep', 'label' => 'Tagihan pelanggan', 'names' => ['[C1] Pelanggan'], 'route' => 'hauling.invoices.index'],
            ['period' => 'Sep', 'label' => 'Gaji karyawan', 'names' => ['[K1] Admin'], 'route' => 'shared.payroll.index'],
        ], PeriodClose::missing($this->hl, '2026-09-30'));

        $open->update(['status' => 'cancelled']);
        Slip::generate($this->sep);
        Settlement::generate($this->sep);
        Invoice::generate($this->sep);
        Payroll::post($this->sep, []);
        $this->assertSame([], PeriodClose::missing($this->hl, '2026-09-30'));

        $this->hl->update(['locked_until' => '2026-09-30']);
        $this->assertSame([], PeriodClose::made($this->hl, '2026-10-31')); // moving forward reopens nothing
        $this->assertNotContains('Sep', array_column(PeriodClose::missing($this->hl, '2026-10-31'), 'period')); // Sep is behind the lock already
        $this->assertSame([['period' => 'Sep', 'docs' => ['1 slip sopir', '1 settlement mitra', '1 tagihan', '1 slip gaji']]], PeriodClose::made($this->hl, '2026-09-15'));
    }
}
