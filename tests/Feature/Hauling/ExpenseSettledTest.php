<?php

namespace Tests\Feature\Hauling;

use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Settlement;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

/** A Mitra truck's Biaya Lain is closed once its period is settled (user, 2026-11-16): the settlement is a copy. */
class ExpenseSettledTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    private function refused(callable $f): bool
    {
        try {
            $f();
        } catch (HttpException $e) {
            return $e->getStatusCode() === 409 && str_contains($e->getMessage(), 'sudah masuk settlement');
        }

        return false;
    }

    public function test_a_partner_trucks_cost_in_a_settled_period_cant_be_added_changed_or_deleted(): void
    {
        $this->world();
        $cost = fn (string $date, $truck = null) => Expense::record(['truck_id' => ($truck ?? $this->partnerTruck)->id, 'date' => $date, 'kind' => 'toll', 'amount' => 50000], $this->hl->id);
        $sep = $cost('2026-09-05');
        $oct = $cost('2026-10-05');
        Settlement::generate($this->sep);

        $this->assertTrue($this->refused(fn () => $cost('2026-09-06')), 'added');
        $this->assertTrue($this->refused(fn () => $sep->update(['amount' => 60000])), 'changed');
        $this->assertTrue($this->refused(fn () => $sep->delete()), 'deleted');
        $this->assertTrue($this->refused(fn () => $oct->update(['date' => '2026-09-20'])), 'moved into the settled period');
        $this->assertSame(50000.0, $sep->fresh()->amount);

        $sep->fresh()->save();                                  // nothing changed (a work order synced again): passes
        $cost('2026-09-06', $this->own)->update(['amount' => 1]); // an own truck has no settlement
        $oct->fresh()->update(['amount' => 70000]);            // the next period is still open (fresh: the refused move is still on $oct)
        $this->assertSame(70000.0, $oct->fresh()->amount);
    }

    public function test_a_partner_trucks_fuel_claim_in_a_settled_period_is_refused_but_can_still_be_decided(): void
    {
        $this->world();
        $claim = fn (string $date, $truck = null) => FuelClaim::create(['company_id' => $this->hl->id, 'number' => 'KS-'.uniqid(), 'date' => $date,
            'truck_id' => ($truck ?? $this->partnerTruck)->id, 'driver_id' => $this->driver->id, 'port_liters' => 100, 'port_price' => 10000]);
        $sep = $claim('2026-09-10');
        Settlement::generate($this->sep);

        $this->assertTrue($this->refused(fn () => $claim('2026-09-11')), 'added');
        $this->assertTrue($this->refused(fn () => $sep->update(['port_liters' => 120])), 'changed');
        $this->assertTrue($this->refused(fn () => $sep->delete()), 'deleted');
        $sep->fresh()->update(['status' => 'approved', 'decided_at' => now()]); // deciding doesn't change the cost
        $claim('2026-09-11', $this->own);
        $claim('2026-10-05');
    }

    public function test_the_settlement_shows_where_todays_laba_per_truk_has_moved(): void
    {
        $this->world();
        $this->trip($this->partnerTruck, '2026-09-10');
        $cost = Expense::record(['truck_id' => $this->partnerTruck->id, 'date' => '2026-09-05', 'kind' => 'toll', 'amount' => 50000], $this->hl->id);
        Settlement::generate($this->sep);
        $settlement = Settlement::sole();
        $this->assertSame([], $settlement->gaps());

        Expense::whereKey($cost->id)->update(['amount' => 80000]); // a bulk update skips the model guard
        $this->assertSame([['truck' => 'T2', 'field' => 'other', 'saved' => 50000.0, 'now' => 80000.0]], $settlement->fresh()->gaps());
    }
}
