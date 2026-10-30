<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\User;
use App\Models\Workshop\WorkOrder;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Every new Bengkel WSTA page opens for the workshop admin on the seeded sample. */
class WorkshopSampleTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_page_renders_on_the_seeded_sample(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->actingAs(User::where('email', 'bengkel@armada.test')->first());
        $ws = 'WS';
        $done = WorkOrder::where('company_id', Company::where('code', $ws)->value('id'))->whereNotNull('out_at')->value('id');

        $this->get("/{$ws}")->assertInertia(fn (Page $p) => $p->component('workshop/dashboard')->where('kpis.open', 4)->has('inWorkshop', 4)
            ->where('nav.0.items.0.legacy', false)->where('nav.1.items.0.legacy', true)); // Work Order moved, Barang & Stok not yet
        foreach (['work-order' => 'work-orders/index', 'work-order/baru' => 'work-orders/form', "work-order/{$done}" => 'work-orders/show',
            "work-order/{$done}/ubah" => 'work-orders/form', 'papan-mekanik' => 'board', 'komisi' => 'commissions', 'piutang' => 'receivables',
            'stok-opname' => 'opnames/index', 'stok-opname/baru' => 'opnames/create', 'kendaraan' => 'vehicles/index', 'mekanik' => 'mechanics/index'] as $path => $page) {
            $this->get("/{$ws}/{$path}")->assertOk()->assertInertia(fn (Page $p) => $p->component("workshop/{$page}"));
        }
    }
}
