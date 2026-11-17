<?php

namespace Tests\Feature\Hauling;

use App\Models\Contact;
use App\Models\Hauling\Settlement;
use App\Models\Hauling\Slip;
use App\Models\Hauling\Trip;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

/** A trip can't land in a period whose slip or settlement is made: the generators skip who already has one (user, 2026-11-17). */
class LateTripTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    private function refused(callable $f): bool
    {
        try {
            $f();
        } catch (HttpException $e) {
            return $e->getStatusCode() === 409 && str_contains($e->getMessage(), 'sudah dibuat');
        }

        return false;
    }

    public function test_a_trip_cant_be_added_finished_or_moved_into_a_slipped_or_settled_period(): void
    {
        $this->world();
        $other = Contact::create(['code' => 'D2', 'name' => 'Sopir Dua', 'is_driver' => true]);
        $issue = fn ($truck, string $date, $driver = null) => Trip::issue(['date' => $date, 'truck_id' => $truck->id, 'driver_id' => ($driver ?? $this->driver)->id,
            'route_id' => $this->route->id, 'customer_id' => $this->customer->id]);
        $this->trip($this->own, '2026-09-10');
        $open = $issue($this->own, '2026-09-28');                            // still on the road when the slip is made
        $oct = $issue($this->own, '2026-10-05');
        $issue($this->partnerTruck, '2026-09-12', $other)->update(['pit_kg' => 20000, 'destination_kg' => 20000]);

        Settlement::generate($this->sep);
        $this->assertTrue($this->refused(fn () => $issue($this->partnerTruck, '2026-09-20', $other)), 'the mitra is settled');
        $issue($this->own, '2026-09-20', $other)->update(['pit_kg' => 20000, 'destination_kg' => 20000]); // own truck, driver not slipped yet

        Slip::generate($this->sep);
        $this->assertTrue($this->refused(fn () => $issue($this->own, '2026-09-20')), 'added');
        $this->assertTrue($this->refused(fn () => $open->update(['pit_kg' => 20000, 'destination_kg' => 20000])), 'finished');
        $this->assertTrue($this->refused(fn () => $oct->update(['date' => '2026-09-25'])), 'moved');
        $this->assertSame('open', $open->fresh()->status);

        $open->fresh()->update(['status' => 'cancelled']);                   // cancelling stays allowed
        $oct->fresh()->update(['pit_kg' => 20000, 'destination_kg' => 20000]); // the next period is open
        $this->assertSame('done', $oct->fresh()->status);
    }
}
