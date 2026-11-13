<?php

namespace Tests\Feature;

use App\Models\Contact;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Route;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Kantin\Sale;
use App\Models\User;
use App\Models\Workshop\WorkOrder;
use App\Models\Workshop\WorkOrderLine;
use App\Support\BusinessTime;
use App\Support\Feed;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** The business channels on Discord (App\Support\Feed): what each action posts, where, and never on a rolled-back save. */
class FeedTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->withoutDefer();
        config(['services.discord' => ['webhook_url' => null, 'kantin' => 'https://discord.test/kantin', 'workshop' => 'https://discord.test/workshop', 'hauling' => 'https://discord.test/hauling']]);
        Http::fake();
    }

    /** [channel, content] of every post so far */
    private function posts(): array
    {
        return Http::recorded()->map(fn ($r) => [basename($r[0]->url()), $r[0]['content']])->all();
    }

    private function as(string $email): static
    {
        return $this->actingAs(User::where('email', $email)->first());
    }

    public function test_a_cancelled_kantin_sale_posts_to_the_kantin_channel(): void
    {
        $sale = Sale::where('payment', 'cash')->whereNull('source')->latest('id')->first();
        $this->as('kantin@armada.test')->delete("/KT/penjualan/{$sale->id}")->assertSessionHas('success');

        [[$channel, $text]] = $this->posts();
        $this->assertSame('kantin', $channel);
        $this->assertStringContainsString("**Nota dibatalkan** {$sale->number}", $text);
        $this->assertStringContainsString('oleh Kepala Kantin', $text);
        $this->assertStringStartsWith('[testing] ', $text, 'outside production the server is named');
    }

    public function test_work_order_finish_and_payment_post_to_the_workshop_channel(): void
    {
        $wo = WorkOrder::whereNull('source')->whereHas('lines')->latest('id')->first();
        $wo->forceFill(['out_at' => null])->saveQuietly(); // the sample has no open job with lines: reopen one
        $this->as('bengkel@armada.test')->post("/WS/work-order/{$wo->id}/selesai")->assertSessionHas('success');
        $wo->refresh();
        $this->assertStringContainsString("**Selesai** {$wo->number}", $this->posts()[0][1]);
        $this->assertStringContainsString('Rp '.number_format($wo->total, 0, ',', '.'), $this->posts()[0][1]);

        $credit = WorkOrder::unpaid()->whereNull('source')->first();
        $this->as('akuntan@armada.test')->post("/WS/piutang/{$credit->id}/bayar", ['date' => BusinessTime::today()->toDateString(), 'amount' => 1000]);
        [$channel, $text] = $this->posts()[1];
        $this->assertSame('workshop', $channel);
        $this->assertStringContainsString("**Pembayaran** {$credit->number}", $text);
        $this->assertStringContainsString('Rp 1.000 · sisa', $text);

        $this->delete("/WS/piutang/{$credit->id}/bayar/".$credit->receipts()->latest('id')->value('id'))->assertSessionHas('success');
        [$channel, $text] = $this->posts()[2];
        $this->assertSame('workshop', $channel);
        $this->assertStringContainsString("**Pembayaran dihapus** {$credit->number}", $text);
        $this->assertStringContainsString('oleh Akuntan', $text);
    }

    public function test_a_trip_posts_when_it_leaves_arrives_and_is_cancelled(): void
    {
        $truck = Truck::where('active', true)->first();
        $form = ['date' => BusinessTime::today()->toDateString(), 'truck_id' => $truck->id, 'driver_id' => Contact::role('driver')->value('id'),
            'route_id' => Route::value('id'), 'customer_id' => Trip::value('customer_id')];
        $this->as('admin.hauling@armada.test')->post('/HL/surat-tugas', $form)->assertSessionHas('success');
        $trip = Trip::latest('id')->first();
        $this->post("/HL/surat-tugas/{$trip->id}/timbangan", ['pit_kg' => 30000, 'destination_kg' => 29000])->assertSessionHas('success');

        $open = Trip::where('status', 'open')->first();
        $this->as('hauling@armada.test')->post("/HL/surat-tugas/{$open->id}/batal")->assertSessionHas('success');

        $posts = $this->posts();
        $this->assertSame(['hauling', 'hauling', 'hauling'], array_column($posts, 0));
        $this->assertStringContainsString("**Berangkat** {$trip->number} · {$truck->code}", $posts[0][1]);
        $this->assertStringContainsString('netto 29.000 kg · susut 3,33%', $posts[1][1]);
        $this->assertStringContainsString('⚠️ susut di atas toleransi', $posts[1][1]);
        $this->assertStringContainsString("**Batal** {$open->number}", $posts[2][1]);
    }

    public function test_a_fuel_claim_posts_only_over_tolerance(): void
    {
        $claim = FuelClaim::first();
        $s = Setting::for($claim->company_id);
        $s->fuel_tolerance_liters = 0;
        $s->fuel_tolerance_pct = $claim->variance() + 0.01;
        Feed::claimOver($claim, $s);
        $this->assertSame([], $this->posts());
        $s->fuel_tolerance_pct = $claim->variance() - 0.01;
        Feed::claimOver($claim, $s);
        $this->assertStringContainsString("**Solar di atas toleransi** {$claim->number}", $this->posts()[0][1]);
    }

    public function test_nothing_goes_out_for_a_rolled_back_save_or_an_unset_channel(): void
    {
        try {
            DB::transaction(function () {
                Feed::post('kantin', 'tidak jadi');
                throw new \RuntimeException('rollback');
            });
        } catch (\RuntimeException) {
        }
        config(['services.discord.kantin' => null]);
        Feed::post('kantin', 'tanpa webhook');
        Http::assertNothingSent();
    }

    public function test_the_bengkel_summary_flags_parts_that_went_out_at_hpp_zero(): void
    {
        $wo = WorkOrder::whereNull('source')->whereHas('lines', fn ($q) => $q->whereNotNull('unit_cost'))->latest('date')->first();
        $day = $wo->date->toDateString();
        $lines = WorkOrderLine::whereIn('work_order_id', WorkOrder::where('date', $day)->select('id'))->whereNotNull('unit_cost');
        $lines->clone()->update(['unit_cost' => 1000]);
        $this->artisan('feed:day', ['--date' => $day]);
        $this->assertStringNotContainsString('HPP Rp 0', collect($this->posts())->keyBy(0)['workshop'][1]);

        $part = $lines->clone()->with('item')->first();
        $part->update(['unit_cost' => 0]);
        $this->artisan('feed:day', ['--date' => $day]);
        $this->assertStringContainsString('⚠️ Keluar dengan HPP Rp 0, laba kotor terlalu tinggi: '.$part->item->name, collect($this->posts())->where(0, 'workshop')->last()[1]);
    }

    public function test_the_day_summaries_post_at_00_05_wita_for_the_day_before(): void
    {
        $day = Sale::whereNull('source')->max('date');
        $this->artisan('feed:day', ['--date' => $day])->assertSuccessful();

        $posts = collect($this->posts())->keyBy(0);
        $this->assertMatchesRegularExpression('/\*\*Kantin, .*\*\*\n\d+ nota · Rp [\d.]+ \(tunai Rp [\d.]+, kredit Rp [\d.]+(, lembar harian Rp [\d.]+)?\) · laba kotor/', $posts['kantin'][1]);
        $this->assertMatchesRegularExpression('/\d+ masuk · \d+ selesai · penjualan Rp [\d.]+ · laba kotor .*\nPembayaran diterima Rp [\d.]+ · piutang terbuka Rp [\d.]+/', $posts['workshop'][1]);
        $this->assertTrue(Http::recorded()->every(fn ($r) => $r[0] instanceof Request && $r[0]->method() === 'POST'));
    }
}
