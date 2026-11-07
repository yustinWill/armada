<?php

namespace Tests\Feature\Ui;

use App\Models\Item;
use App\Models\Kantin\Sale;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Kasir sees stock and selling prices, never what goods cost (user, 2026-11-05). */
class KasirCostsTest extends TestCase
{
    use RefreshDatabase;

    public function test_no_page_kasir_opens_carries_a_cost(): void
    {
        $this->seed(DatabaseSeeder::class);
        $kasir = User::whereHas('companies', fn ($q) => $q->where('role', 'kasir'))->firstOrFail();
        $sale = Sale::withoutGlobalScopes()->firstOrFail();
        $item = Item::withoutGlobalScopes()->where('company_id', $sale->company_id)->firstOrFail();
        $this->actingAs($kasir);

        $this->get('/KT')->assertRedirect('/KT/kasir');
        $this->get('/KT/pembelian')->assertForbidden();
        $this->get('/KT/pembelian/baru')->assertForbidden();
        $this->get("/KT/barang/{$item->id}")->assertForbidden();
        $this->get('/KT/laba-rugi')->assertForbidden();

        foreach (['/KT/kasir', '/KT/penjualan', "/KT/penjualan/{$sale->id}", '/KT/barang', '/KT/barang?flag=no_cost&sort=stock_value', '/KT/siapa-berutang', '/KT/kontak', '/KT/periode'] as $url) {
            $page = html_entity_decode($this->get($url)->assertOk()->getContent());
            $this->assertDoesNotMatchRegularExpression('/"(hpp|margin|buyPrice|unitCost|avg|cost)"|"stockValue":[^n]/', $page, $url);
        }
    }

    public function test_the_kantin_head_still_sees_costs(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->actingAs(User::whereHas('companies', fn ($q) => $q->where('role', 'kepala')->where('code', 'KT'))->firstOrFail());

        $this->assertStringContainsString('"avg"', html_entity_decode($this->get('/KT/barang')->assertOk()->getContent()));
        $this->get('/KT')->assertOk();
    }
}
