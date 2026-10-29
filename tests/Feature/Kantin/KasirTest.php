<?php

namespace Tests\Feature\Kantin;

use App\Filament\App\Pages\Kantin\Kasir;
use App\Filament\App\Pages\Kantin\SiapaBerutang;
use App\Filament\App\Resources\Kantin\Sales\Pages\ListSales;
use App\Filament\App\Resources\Kantin\Sales\Pages\ViewSale;
use App\Filament\App\Resources\Kantin\Sales\SaleResource;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Item;
use App\Models\Kantin\Sale;
use App\Models\StockMovement;
use App\Models\User;
use App\Services\Kantin\Report;
use App\Services\Stock;
use Database\Seeders\BaseSeeder;
use Database\Seeders\KantinSeeder;
use Filament\Facades\Filament;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Livewire\Livewire;
use RuntimeException;
use Tests\TestCase;

class KasirTest extends TestCase
{
    use RefreshDatabase;

    private Company $kt;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(BaseSeeder::class);
        $this->actingAs(User::where('email', 'kantin@armada.test')->first());
        $this->kt = Company::where('code', Company::KANTIN)->first();
        Filament::setCurrentPanel('app');
        Filament::setTenant($this->kt);
        Filament::getCurrentPanel()->bootTenancy();
        Carbon::setTestNow('2026-10-05 10:00');
    }

    private function item(string $code): Item
    {
        return Item::where('company_id', $this->kt->id)->where('code', $code)->first();
    }

    public function test_a_potong_sale_numbers_posts_stock_at_moving_average_hpp_and_writes_a_deduction(): void
    {
        $milk = $this->item('BR-MILKU-STRAWBERRY'); // 77 opening @3000 + 12 bought @3000
        Stock::post($milk, '2026-10-01', 11, 4000, 'adjustment'); // now 100 on hand, value 311000 → average 3110
        $before = $milk->onHand();
        $buyer = Contact::where('code', 'K-02')->first();

        Livewire::test(Kasir::class)
            ->set('search', 'milku straw')->call('addFirst')
            ->call('add', $milk->id)
            ->set('data.contact_id', $buyer->id)
            ->set('data.payment', 'potong')
            ->call('save')
            ->assertHasNoErrors()
            ->assertSet('cart', []);

        $sale = Sale::with('lines')->latest('id')->first();
        $this->assertSame('KS-2610-0001', $sale->number);
        $this->assertSame('potong', $sale->payment);
        $this->assertSame(10000.0, $sale->total); // 2 × 5000
        $this->assertSame(3110.0, $sale->lines[0]->cost);
        $this->assertSame(6220.0, $sale->hpp);
        $this->assertSame($before - 2, $milk->onHand());
        $this->assertSame(-6220.0, (float) $milk->movements()->where('source', 'sale')->value('value'));

        $deduction = Deduction::where('source', 'kantin_sale')->where('source_id', $sale->id)->first();
        $this->assertSame($buyer->id, $deduction->contact_id);
        $this->assertSame($this->kt->id, $deduction->company_id);
        $this->assertSame(10000.0, $deduction->amount);
        $this->assertNull($deduction->settled_at);
    }

    public function test_a_walk_in_pays_cash_only_and_credit_shows_in_siapa_berutang_until_paid(): void
    {
        $tea = $this->item('BR-TEH-RIO');

        Livewire::test(Kasir::class)
            ->call('add', $tea->id)
            ->set('data.payment', 'potong') // no buyer
            ->call('save');
        $this->assertSame(0, Sale::count());

        $buyer = Contact::where('code', 'D-03')->first();
        Livewire::test(Kasir::class)
            ->call('add', $tea->id, 3)
            ->set('data.contact_id', $buyer->id)
            ->set('data.payment', 'credit')
            ->call('save');
        $this->assertSame(0, Deduction::count());

        $owing = SiapaBerutang::owing($this->kt->id)->get();
        $this->assertSame([$buyer->id], $owing->pluck('id')->all());
        $this->assertEquals(3000, $owing[0]->credit);

        Livewire::test(SiapaBerutang::class)->callTableAction('pay', $owing[0]);
        $this->assertCount(0, SiapaBerutang::owing($this->kt->id)->get());
        $this->assertNotNull(Sale::first()->paid_at);
    }

    public function test_cancelling_a_sale_returns_its_stock_and_drops_its_open_deduction_but_not_a_settled_one(): void
    {
        $item = $this->item('BR-OKY-JERUK');
        $before = $item->onHand();
        $make = function () use ($item) {
            $sale = Sale::create(['company_id' => $this->kt->id, 'number' => 'KS-T-'.uniqid(), 'date' => '2026-10-05',
                'contact_id' => Contact::where('code', 'K-05')->value('id'), 'payment' => 'potong']);
            $sale->lines()->create(['item_id' => $item->id, 'qty' => 4, 'price' => 1000]);
            $sale->post();

            return $sale;
        };

        $make()->void();
        $this->assertSame($before, $item->onHand());
        $this->assertSame(0, Deduction::count());

        $settled = $make();
        Deduction::query()->update(['settled_at' => now(), 'settled_by' => 'slip:1']);
        $this->expectException(RuntimeException::class);
        $settled->void();
    }

    public function test_batalkan_works_from_the_list_and_the_view_page(): void
    {
        $this->seed(KantinSeeder::class);
        [$a, $b] = Sale::latest('id')->take(2)->get();

        Livewire::test(ListSales::class)->callTableAction('void', $a)->assertNotified("{$a->number} dibatalkan");
        Livewire::test(ViewSale::class, ['record' => $b->getRouteKey()])->callAction('void')->assertRedirect(SaleResource::getUrl());

        $this->assertSame(0, Sale::whereKey([$a->id, $b->id])->count());
        $this->assertSame(0, StockMovement::where('source', 'sale')->whereIn('source_id', [$a->id, $b->id])->count());
    }

    public function test_the_seeded_days_add_up_to_the_sheet(): void
    {
        $this->seed(KantinSeeder::class);
        $sheet = collect(BaseSeeder::rows(BaseSeeder::sample()['kantin']['dailyCols'], BaseSeeder::sample()['kantin']['daily']))->keyBy('date');
        $days = Report::days($this->kt, '2026-09-13', '2026-09-30');

        $this->assertSame($sheet->keys()->all(), $days->keys()->all());
        foreach ($sheet as $date => $d) {
            $this->assertEquals($d['amount'], $days[$date]['amount'], $date);
            $this->assertSame($d['sales'], $days[$date]['count'], $date);
        }
        $this->assertSame(30, Sale::count());
        $this->assertSame(10, Deduction::where('source', 'kantin_sale')->count());
        $this->assertSame(['BR-76-APEL', 'BR-COLA', 'BR-FNTA-MRH', 'BR-PINBOLT', 'BR-SPRTE'], Report::overpriced($this->kt)->pluck('code')->sort()->values()->all());
    }
}
