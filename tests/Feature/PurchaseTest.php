<?php

namespace Tests\Feature;

use App\Filament\App\Resources\Shared\Purchases\Pages\CreatePurchase;
use App\Filament\App\Resources\Shared\Purchases\Pages\EditPurchase;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Purchase;
use App\Models\User;
use Database\Seeders\BaseSeeder;
use Filament\Facades\Filament;
use Filament\Forms\Components\Repeater;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use Tests\TestCase;

class PurchaseTest extends TestCase
{
    use RefreshDatabase;

    public function test_saving_a_purchase_numbers_it_and_posts_its_stock_and_an_edit_reposts(): void
    {
        $this->seed(BaseSeeder::class);
        $this->actingAs(User::where('email', 'bengkel@armada.test')->first());
        $ws = Company::where('code', Company::WORKSHOP)->first();
        Filament::setCurrentPanel('app');
        Filament::setTenant($ws);
        Filament::getCurrentPanel()->bootTenancy(); // IdentifyTenant does this in a real request
        $item = Item::where('company_id', $ws->id)->where('kind', 'part')->first();
        $before = $item->onHand();
        $undo = Repeater::fake();

        Livewire::test(CreatePurchase::class)
            ->fillForm([
                'date' => '2026-10-20',
                'contact_id' => Contact::where('code', 'SUP-01')->value('id'),
                'payment' => 'credit',
                'due_on' => '2026-11-20',
                'lines' => [['item_id' => $item->id, 'qty' => 4, 'price' => 25000]],
            ])
            ->call('create')
            ->assertHasNoFormErrors();

        $purchase = Purchase::latest('id')->first();
        $this->assertSame('PB-2610-0001', $purchase->number);
        $this->assertSame(100000.0, $purchase->total);
        $this->assertSame($before + 4, $item->onHand());

        Livewire::test(EditPurchase::class, ['record' => $purchase->getRouteKey()])
            ->fillForm(['lines' => [['item_id' => $item->id, 'qty' => 1, 'price' => 25000]]])
            ->call('save')
            ->assertHasNoFormErrors();

        $this->assertSame($before + 1, $item->onHand());
        $this->assertSame(25000.0, $purchase->fresh()->total);
        $undo();
    }
}
