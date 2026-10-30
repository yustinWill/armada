<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Purchase;
use App\Models\StockMovement;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Every shared screen renders on the seeded sample, as each company's admin. */
class SharedSampleTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_shared_page_renders_on_the_seeded_sample(): void
    {
        $this->seed(DatabaseSeeder::class);
        foreach (['bengkel@armada.test' => 'WS', 'kantin@armada.test' => 'KT', 'hauling@armada.test' => 'HL'] as $email => $code) {
            $this->actingAs(User::where('email', $email)->first());
            $company = Company::where('code', $code)->first();
            $pages = ['kontak' => 'contacts/index', 'periode' => 'periods/index'];
            if ($code !== 'HL') {
                $item = StockMovement::withoutGlobalScopes()->where('company_id', $company->id)->value('item_id');
                $purchase = Purchase::withoutGlobalScopes()->where('company_id', $company->id)->value('id');
                $pages += ['barang' => 'items/index', "barang/{$item}" => 'items/show', 'pembelian' => 'purchases/index', 'pembelian/baru' => 'purchases/form']
                    + ($purchase ? ["pembelian/{$purchase}" => 'purchases/show', "pembelian/{$purchase}/ubah" => 'purchases/form'] : []);
            }
            foreach ($pages as $path => $page) {
                $this->get("/{$code}/{$path}")->assertOk()->assertInertia(fn (Page $p) => $p->component("shared/{$page}"));
            }
        }
    }
}
