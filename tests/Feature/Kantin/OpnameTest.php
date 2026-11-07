<?php

namespace Tests\Feature\Kantin;

use App\Models\Item;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Kantin counts its goods with the same Stok Opname as the workshop (SPEC §2). */
class OpnameTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_kantin_head_posts_a_count_and_kasir_cannot(): void
    {
        $this->seed(DatabaseSeeder::class);
        $role = fn (string $r) => User::whereHas('companies', fn ($q) => $q->where('role', $r)->where('code', 'KT'))->firstOrFail();
        $item = Item::withoutGlobalScopes()->whereHas('company', fn ($q) => $q->where('code', 'KT'))->where('kind', '!=', 'service')->firstOrFail();
        $counted = max(0, $item->onHand() - 2);

        $this->actingAs($role('kasir'))->post('/KT/stok-opname', ['date' => now()->toDateString(), 'counts' => [['item_id' => $item->id, 'counted' => $counted]]])->assertForbidden();

        $this->actingAs($role('kepala'));
        $this->get('/KT/stok-opname/baru')->assertOk();
        $this->post('/KT/stok-opname', ['date' => now()->toDateString(), 'counts' => [['item_id' => $item->id, 'counted' => $counted]]])
            ->assertRedirect()->assertSessionHas('success');
        $this->assertEqualsWithDelta($counted, $item->fresh()->onHand(), 0.001);
        $this->get('/KT/stok-opname')->assertOk();
    }
}
