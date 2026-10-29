<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Item;
use App\Services\Stock;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StockTest extends TestCase
{
    use RefreshDatabase;

    public function test_out_movements_are_valued_at_the_moving_average(): void
    {
        $company = Company::create(['code' => 'WS', 'name' => 'Bengkel', 'short' => 'Bengkel']);
        $item = Item::create(['company_id' => $company->id, 'code' => 'X', 'name' => 'X', 'kind' => 'part', 'buy_price' => 0]);

        Stock::post($item, '2026-09-01', 10, 1000, 'opening');
        Stock::post($item, '2026-09-05', 10, 2000, 'purchase', 1);
        $out = Stock::post($item, '2026-09-06', -5, 99999, 'sale', 1); // the given cost is ignored on the way out

        $this->assertSame(1500.0, $out->unit_cost);
        $this->assertSame(-7500.0, $out->value);
        $this->assertSame(15.0, $item->onHand());
        $this->assertSame(1500.0, $item->averageCost());
        $this->assertSame(1000.0, $item->averageCost('2026-09-02'));
        $this->assertSame(1500.0, $item->averageCost('2026-09-05')); // the same day's purchase counts

        Stock::unpost('purchase', 1);
        $this->assertSame(5.0, $item->onHand());
    }

    public function test_services_carry_no_stock(): void
    {
        $company = Company::create(['code' => 'WS', 'name' => 'Bengkel', 'short' => 'Bengkel']);
        $service = Item::create(['company_id' => $company->id, 'code' => 'SV', 'name' => 'Servis', 'kind' => 'service']);

        $this->assertNull(Stock::post($service, '2026-09-01', -1, null, 'work_order'));
    }
}
