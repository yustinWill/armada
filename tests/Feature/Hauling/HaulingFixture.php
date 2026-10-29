<?php

namespace Tests\Feature\Hauling;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Place;
use App\Models\Hauling\Rate;
use App\Models\Hauling\Route;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Hauling\Wage;
use App\Models\Period;

/**
 * A small hauling world with round numbers: route 50 km / 50 L standard, default wage 100.000,
 * truck T1 earns 150.000 on it, advance 20%, contract 2.000 Rp/ton-km from 1 Sep, fuel 10.000/L, tolerance 10%.
 */
trait HaulingFixture
{
    protected Company $hl;

    protected Period $sep;

    protected Period $oct;

    protected Route $route;

    protected Truck $own;

    protected Truck $partnerTruck;

    protected Contact $driver;

    protected Contact $customer;

    protected Contact $partner;

    protected function world(): void
    {
        $this->hl = Company::create(['code' => Company::HAULING, 'name' => 'Hauling', 'short' => 'Hauling']);
        $c = ['company_id' => $this->hl->id];
        $this->sep = Period::create($c + ['code' => 'S', 'name' => 'Sep', 'starts_on' => '2026-09-01', 'ends_on' => '2026-09-30']);
        $this->oct = Period::create($c + ['code' => 'O', 'name' => 'Okt', 'starts_on' => '2026-10-01', 'ends_on' => '2026-10-31']);
        Setting::create($c + ['advance_pct' => 0.2, 'fuel_tolerance_pct' => 0.1, 'fuel_price_port' => 10000, 'fuel_price_wsta' => 12000]);
        $pit = Place::create($c + ['code' => 'P', 'name' => 'Pit', 'kind' => 'pit']);
        $port = Place::create($c + ['code' => 'L', 'name' => 'Port', 'kind' => 'port']);
        $this->route = Route::create($c + ['code' => 'R1', 'origin_id' => $pit->id, 'destination_id' => $port->id, 'km' => 50, 'standard_liters' => 50, 'default_wage' => 100000]);
        $this->driver = Contact::create(['code' => 'D1', 'name' => 'Sopir', 'is_driver' => true]);
        $this->customer = Contact::create(['code' => 'C1', 'name' => 'Pelanggan', 'is_customer' => true]);
        $this->partner = Contact::create(['code' => 'M1', 'name' => 'Mitra', 'is_partner' => true]);
        $this->own = Truck::create($c + ['code' => 'T1', 'leasing_per_period' => 1000000]);
        $this->partnerTruck = Truck::create($c + ['code' => 'T2', 'partner_id' => $this->partner->id, 'dp_per_period' => 500000, 'dp_left' => 300000]);
        Wage::create(['route_id' => $this->route->id, 'truck_id' => $this->own->id, 'amount' => 150000]);
        Rate::create($c + ['customer_id' => $this->customer->id, 'valid_from' => '2026-09-01', 'rate_ton_km' => 2000, 'weight_basis' => 'destination', 'shrink_tolerance_pct' => 0.005]);
    }

    /** A finished trip: 20 t at the pit, $dest kg at the port. */
    protected function trip(Truck $truck, string $date, float $dest = 20000, float $pit = 20000): Trip
    {
        $trip = Trip::issue(['date' => $date, 'truck_id' => $truck->id, 'driver_id' => $this->driver->id, 'route_id' => $this->route->id, 'customer_id' => $this->customer->id]);
        $trip->update(['pit_kg' => $pit, 'destination_kg' => $dest]);

        return $trip->fresh();
    }
}
