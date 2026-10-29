<?php

namespace Tests\Feature\Workshop;

use App\Models\User;
use App\Models\Workshop\WorkOrder;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Every workshop screen opens for the workshop admin on the seeded sample. */
class WorkshopPagesTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_workshop_admin_can_open_every_screen(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->actingAs(User::where('email', 'bengkel@armada.test')->first());
        $done = WorkOrder::done()->where('payment', 'potong')->value('id');
        $open = WorkOrder::open()->value('id');

        foreach (['', 'work-order', 'work-order/create', "work-order/{$done}", "work-order/{$done}/edit", "work-order/{$open}",
            'papan-mekanik', 'komisi', 'piutang', 'kendaraan', 'mekanik', 'stok-opname', 'stok-opname/create', 'barang', 'pembelian'] as $path) {
            $this->get("/app/WS/{$path}")->assertOk();
        }
    }
}
