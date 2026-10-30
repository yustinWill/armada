<?php

namespace Tests\Feature\Kantin;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Item;
use App\Models\Kantin\Sale;
use App\Models\User;
use App\Services\Kantin\Debts;
use App\Services\Kantin\Report;
use Database\Seeders\BaseSeeder;
use Database\Seeders\KantinSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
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
        app()->instance(Company::CURRENT, $this->kt); // what UseCompany binds on a request
        Carbon::setTestNow('2026-10-05 10:00');
    }

    private function item(string $code): Item
    {
        return Item::where('company_id', $this->kt->id)->where('code', $code)->first();
    }

    public function test_cancelling_a_sale_returns_its_stock_but_not_once_a_pay_run_deducted_it(): void
    {
        $item = $this->item('BR-OKY-JERUK');
        $before = $item->onHand();
        $make = function () use ($item) {
            $sale = Sale::create(['company_id' => $this->kt->id, 'number' => 'KS-T-'.uniqid(), 'date' => '2026-10-05',
                'contact_id' => Contact::where('code', 'K-05')->value('id'), 'payment' => 'credit']);
            $sale->lines()->create(['item_id' => $item->id, 'qty' => 4, 'price' => 1000]);
            $sale->post();

            return $sale;
        };

        $make()->void();
        $this->assertSame($before, $item->onHand());

        $settled = $make();
        Debts::include($settled->contact_id, '2026-10-05');
        $this->expectException(RuntimeException::class);
        $settled->void();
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
        $this->assertSame(0, Deduction::count()); // the sheet's potong is kredit until a pay run deducts it
        $this->assertSame(11, Sale::where('payment', 'credit')->count()); // 10 sheet potong + 1 kredit
        $this->assertSame(['BR-76-APEL', 'BR-COLA', 'BR-FNTA-MRH', 'BR-PINBOLT', 'BR-SPRTE'], Report::overpriced($this->kt)->pluck('code')->sort()->values()->all());
    }
}
