<?php

namespace Tests\Feature\Hauling;

use App\Filament\App\Resources\Hauling\FuelClaims\Pages\ManageFuelClaims;
use App\Filament\App\Resources\Hauling\Slips\Pages\ListSlips;
use App\Filament\App\Resources\Hauling\Trips\Pages\ManageTrips;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Slip;
use App\Models\Hauling\Trip;
use App\Models\User;
use Filament\Facades\Filament;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use Tests\TestCase;

/** The admin's day through the screens: issue, weigh, claim fuel, approve, close the period. */
class ScreensTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    public function test_issue_weigh_claim_and_slip_through_the_pages(): void
    {
        $this->world();
        $user = User::create(['name' => 'Admin', 'email' => 'a@test', 'password' => 'x']);
        $user->companies()->attach($this->hl);
        $this->actingAs($user);
        Filament::setCurrentPanel('app');
        Filament::setTenant($this->hl);
        Filament::getCurrentPanel()->bootTenancy();

        Livewire::test(ManageTrips::class)
            ->callAction('create', data: ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
                'route_id' => $this->route->id, 'customer_id' => $this->customer->id, 'do_number' => '777'])
            ->assertHasNoActionErrors();
        $trip = Trip::sole();
        $this->assertSame(30000.0, $trip->advance);

        Livewire::test(ManageTrips::class)
            ->callTableAction('weigh', $trip, data: ['pit_kg' => 20100, 'destination_kg' => 20000])
            ->assertHasNoTableActionErrors();
        $this->assertSame(2000000.0, $trip->fresh()->income);

        Livewire::test(ManageFuelClaims::class)
            ->callAction('create', data: ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
                'trip_ids' => [$trip->id], 'port_liters' => 60, 'wsta_liters' => 0])
            ->assertHasNoActionErrors();
        $claim = FuelClaim::sole();
        $this->assertSame(50.0, $claim->standard_liters);
        $this->assertSame($claim->id, $trip->fresh()->fuel_claim_id);

        Livewire::test(ManageFuelClaims::class)->callTableAction('deduct', $claim)->assertHasNoTableActionErrors();
        $this->assertSame('deducted', $claim->fresh()->status); // 60 L vs 55 allowed: 5 L × 10.000

        Livewire::test(ListSlips::class)->callTableAction('generate', data: ['period_id' => $this->sep->id]);
        $this->assertSame(150000.0 - 30000 - 50000, Slip::sole()->net);
    }
}
