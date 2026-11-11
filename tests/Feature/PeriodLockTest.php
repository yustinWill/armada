<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Concerns\LockedByDate;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Hauling;
use App\Models\Kantin\DayTotal;
use App\Models\Kantin\Sale;
use App\Models\Period;
use App\Models\Purchase;
use App\Models\PurchasePayment;
use App\Models\Shared\OperatingCost;
use App\Models\Shared\PaySlip;
use App\Models\StockMovement;
use App\Models\User;
use App\Models\Workshop;
use App\Support\BusinessTime;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

/** Tanggal penguncian (Company::locked_until, App\Models\Concerns\LockedByDate). */
class PeriodLockTest extends TestCase
{
    use RefreshDatabase;

    /** Every model with the lock: a test fails when one is added without being listed here. */
    private const LOCKED = [
        Purchase::class, PurchasePayment::class, Deduction::class, StockMovement::class, Period::class,
        Workshop\WorkOrder::class, Workshop\Receipt::class, Workshop\Opname::class, Workshop\Commission::class,
        Hauling\Trip::class, Hauling\FuelClaim::class, Hauling\Expense::class, Hauling\Invoice::class, Hauling\InvoicePayment::class,
        Hauling\TankCheck::class, Hauling\Slip::class, Hauling\Settlement::class,
        Sale::class, DayTotal::class, PaySlip::class, OperatingCost::class,
    ];

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $purchase = Purchase::latest('id')->first(); // the sample data pays no supplier
        PurchasePayment::create(['purchase_id' => $purchase->id, 'date' => $purchase->date, 'amount' => 1000]);
        Workshop\Opname::forceCreate(['company_id' => $purchase->company_id, 'number' => 'SO-UJI', 'date' => $purchase->date]); // nor counts stock
        // nor posts commission or pay, nor checks a tank
        $ws = Period::where('company_id', $purchase->company_id)->orderBy('starts_on')->first();
        $contact = Contact::first();
        Workshop\Commission::query()->exists() || Workshop\Commission::forceCreate(['company_id' => $ws->company_id, 'period_id' => $ws->id, 'contact_id' => $contact->id, 'service_lines' => 1, 'days_worked' => 1, 'share' => 1, 'net' => 1]);
        OperatingCost::forceCreate(['company_id' => $ws->company_id, 'number' => 'BO-UJI', 'date' => $purchase->date, 'kind' => 'electricity', 'amount' => 1000]);
        PaySlip::query()->exists() || PaySlip::forceCreate(['company_id' => $ws->company_id, 'period_id' => $ws->id, 'contact_id' => $contact->id, 'number' => 'GJ-UJI', 'base_pay' => 1, 'net' => 1]);
        $truck = Hauling\Truck::first();
        Hauling\TankCheck::query()->exists() || Hauling\TankCheck::forceCreate(['company_id' => $truck->company_id, 'truck_id' => $truck->id, 'date' => now()->subDays(2)->toDateString(), 'liters' => 10, 'note' => 'uji', 'created_by' => User::first()->id]);
    }

    private function lock(Model $m): Company
    {
        $this->assertNotNull($m->lockDate(), $m::class.' has no lock date');
        $company = Company::find($m->lockCompanyId());
        $company->update(['locked_until' => $m->lockDate()->toDateString()]);

        return $company;
    }

    private function refused(callable $f): bool
    {
        try {
            $f();
        } catch (HttpException $e) {
            return $e->getStatusCode() === 409 && str_contains($e->getMessage(), 'dikunci sampai');
        }

        return false;
    }

    public function test_every_dated_model_carries_the_lock(): void
    {
        $with = collect(glob(app_path('Models/{,*/}*.php'), GLOB_BRACE))
            ->map(fn ($f) => 'App\\Models\\'.str_replace(['/', '.php'], ['\\', ''], substr($f, strlen(app_path('Models/')))))
            ->filter(fn ($c) => class_exists($c) && in_array(LockedByDate::class, class_uses_recursive($c), true))->sort()->values();
        $this->assertEquals(collect(self::LOCKED)->sort()->values(), $with);
    }

    public function test_a_locked_record_cant_be_saved_deleted_or_copied_in(): void
    {
        foreach (self::LOCKED as $class) {
            $m = $class::query()->latest('id')->get()->first(fn (Model $m) => $m->lockDate()); // an open work order has no date yet: not locked
            $this->assertNotNull($m, "sample data has no {$class}");
            $company = $this->lock($m);

            $this->assertTrue($this->refused(fn () => $m->save()), "{$class}: save");
            $this->assertTrue($this->refused(fn () => $m->delete()), "{$class}: delete");
            $this->assertTrue($this->refused(fn () => $m->replicate()->save()), "{$class}: a new one dated inside");
            $this->assertTrue($class::whereKey($m->getKey())->exists(), "{$class}: still there");

            $company->update(['locked_until' => $m->lockDate()->copy()->subDay()->toDateString()]);
            $this->assertFalse($this->refused(fn () => $m->save()), "{$class}: the day after the lock is open");
            $company->update(['locked_until' => null]);
        }
    }

    public function test_moving_a_record_into_the_locked_range_is_refused(): void
    {
        $expense = Hauling\Expense::latest('id')->first();
        Company::find($expense->company_id)->update(['locked_until' => $expense->date->copy()->subDays(3)->toDateString()]);
        $this->assertTrue($this->refused(fn () => $expense->update(['date' => $expense->date->copy()->subDays(5)])));
        $expense = $expense->fresh();
        $this->assertFalse($this->refused(fn () => $expense->update(['amount' => $expense->amount + 1])));
    }

    public function test_settling_an_old_record_today_still_works(): void
    {
        $sale = Sale::whereNull('paid_at')->where('payment', 'credit')->latest('id')->first() ?? Sale::latest('id')->first();
        $this->lock($sale);
        $sale->update(['paid_at' => now()]);
        $this->assertNotNull($sale->fresh()->paid_at);

        $deduction = Deduction::latest('id')->first();
        $this->lock($deduction);
        $deduction->update(['settled_at' => now(), 'settled_by' => 'uji']);
        $this->assertSame('uji', $deduction->fresh()->settled_by);

        $slip = Hauling\Slip::latest('id')->first();
        $this->lock($slip);
        $slip->update(['paid_at' => now()]);
        $this->assertTrue($this->refused(fn () => $slip->update(['paid_at' => now(), 'net' => 1])), 'paid plus a figure is a change');
    }

    public function test_only_akuntan_and_pemilik_set_it_and_never_in_the_future(): void
    {
        $hl = Company::where('code', 'HL')->first();
        $this->actingAs(User::where('email', 'hauling@armada.test')->first())->put('/HL/periode/kunci', ['locked_until' => '2026-10-27'])->assertForbidden();
        $this->actingAs(User::where('email', 'akuntan@armada.test')->first())->put('/HL/periode/kunci', ['locked_until' => BusinessTime::today()->addDay()->toDateString()])->assertSessionHasErrors('locked_until');
        $this->put('/HL/periode/kunci', ['locked_until' => '2026-10-27'])->assertSessionHas('success');
        $this->assertSame('2026-10-27', $hl->fresh()->locked_until->toDateString());
        $this->actingAs(User::where('is_owner', true)->first())->put('/HL/periode/kunci', ['locked_until' => null])->assertSessionHas('success');
        $this->assertNull($hl->fresh()->locked_until);
    }

    public function test_a_refused_page_action_shows_the_reason_and_changes_nothing(): void
    {
        $sale = Sale::latest('id')->first();
        $this->lock($sale);
        $this->actingAs(User::where('email', 'kantin@armada.test')->first())
            ->from('/KT/penjualan')->delete("/KT/penjualan/{$sale->id}", [], ['X-Inertia' => 'true'])
            ->assertRedirect('/KT/penjualan')->assertSessionHas('error', fn ($m) => str_contains($m, 'dikunci sampai'));
        $this->assertTrue(Sale::whereKey($sale->id)->exists());

        $this->get('/KT/periode')->assertInertia(fn ($p) => $p->where('lockedUntil', $sale->date->toDateString())->etc());
    }
}
