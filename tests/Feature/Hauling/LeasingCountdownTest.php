<?php

namespace Tests\Feature\Hauling;

use App\Models\Hauling\Settlement;
use App\Models\Hauling\Truck;
use App\Services\Hauling\Leasing;
use App\Services\Hauling\TruckProfit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Sisa leasing counts down when the period closes (user, 2026-11-15). */
class LeasingCountdownTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    public function test_closing_a_period_charges_its_leasing_once_and_stops_at_lunas(): void
    {
        $this->world();
        $truck = Truck::create(['company_id' => $this->hl->id, 'code' => 'LS-1', 'leasing_per_period' => 1000000, 'leasing_left' => 1500000, 'dp_per_period' => 0, 'dp_left' => 0, 'active' => true]);
        $leasing = fn ($period, $id) => TruckProfit::forPeriod($period)[$id]['leasing'];
        $this->sep->update(['closed_at' => now()]); // as the sample close sets it (HaulingCloseSeeder): not "leasing charged"
        $this->assertSame(1000000.0, $leasing($this->sep, $truck->id));

        $this->hl->update(['locked_until' => '2026-09-30']);
        $this->assertSame(1, Leasing::close($this->hl));
        $this->assertSame(500000.0, $truck->fresh()->leasing_left);
        $this->assertSame(1000000.0, $leasing($this->sep, $truck->id)); // as charged
        $this->assertSame(500000.0, $leasing($this->oct, $truck->id));  // open: at most the sisa
        $this->assertSame(0, Leasing::close($this->hl));                // once only
        $this->assertSame(500000.0, $truck->fresh()->leasing_left);

        $this->hl->update(['locked_until' => '2026-10-31']);
        $this->assertSame(1, Leasing::close($this->hl));
        $this->assertSame([0.0, 0.0], [$truck->fresh()->leasing_left, $truck->fresh()->leasing_per_period]); // lunas
        $this->assertSame([1000000.0, 500000.0], [$leasing($this->sep, $truck->id), $leasing($this->oct, $truck->id)]); // history kept

        // no sisa entered (T1): charged in full every period, nothing to count down
        $this->assertSame([1000000.0, 1000000.0], [$leasing($this->sep, $this->own->id), $leasing($this->oct, $this->own->id)]);
        $this->assertSame([0.0, 1000000.0], [$this->own->fresh()->leasing_left, $this->own->fresh()->leasing_per_period]);
    }

    public function test_the_lock_dialog_previews_the_charge_and_warns_about_a_partner_not_settled(): void
    {
        $this->world();
        $truck = Truck::create(['company_id' => $this->hl->id, 'code' => 'LS-2', 'partner_id' => $this->partner->id, 'leasing_per_period' => 2000000, 'leasing_left' => 3000000, 'dp_per_period' => 0, 'dp_left' => 0, 'active' => true]);

        [$sep, $oct] = Leasing::preview($this->hl, '2026-10-31');
        $this->assertSame([3000000.0, 'Sep'], [$sep['total'], $sep['name']]);
        $this->assertSame([
            ['truck' => 'LS-2', 'partner' => 'Mitra', 'amount' => 2000000.0, 'left' => 1000000.0],
            ['truck' => 'T1', 'partner' => null, 'amount' => 1000000.0, 'left' => null], // no sisa entered: not tracked
        ], $sep['trucks']);
        $this->assertSame([['partner' => 'Mitra', 'trucks' => ['LS-2'], 'amount' => 2000000.0]], $sep['unsettled']);
        $this->assertSame(['truck' => 'LS-2', 'partner' => 'Mitra', 'amount' => 1000000.0, 'left' => 0.0], $oct['trucks'][0]); // the rest of the sisa: lunas

        // only a preview: nothing charged, nothing counted down
        $this->assertSame(0, DB::table('hauling_leasing_charges')->count());
        $this->assertSame(3000000.0, $truck->fresh()->leasing_left);
        $this->assertNull($this->sep->fresh()->leasing_charged_at);

        Settlement::generate($this->sep);
        $this->assertSame([], Leasing::preview($this->hl, '2026-09-30')[0]['unsettled']);
    }
}
