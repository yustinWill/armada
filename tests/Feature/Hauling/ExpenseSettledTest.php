<?php

namespace Tests\Feature\Hauling;

use App\Models\Hauling\Expense;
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
}
