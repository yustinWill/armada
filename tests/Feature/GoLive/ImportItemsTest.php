<?php

namespace Tests\Feature\GoLive;

use App\Models\Company;
use App\Models\Item;
use App\Models\StockMovement;
use App\Services\Stock;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** php artisan golive:import-items: the one-time load from the Lark export, a dry run unless --apply. */
class ImportItemsTest extends TestCase
{
    use RefreshDatabase;

    private Company $ws;

    private Item $oli;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-10-30 09:00');
        $this->ws = Company::create(['code' => 'WS', 'name' => 'Bengkel WSTA', 'short' => 'Bengkel']);
        Company::create(['code' => 'HL', 'name' => 'Armada Hauling', 'short' => 'Hauling']);
        app()->instance(Company::CURRENT, $this->ws);
        $this->oli = Item::create(['code' => 'HRN12', 'name' => 'Oli', 'kind' => 'part', 'unit' => 'ltr', 'buy_price' => 1000, 'sell_price' => 3000]);
        Item::create(['code' => 'SV-1', 'name' => 'Servis rem', 'kind' => 'service', 'sell_price' => 100000]);
        Stock::post($this->oli, '2026-10-01', 10, 1000, 'opening');
        Stock::post(Item::create(['code' => 'BR-MINUS', 'name' => 'Terjual lebih', 'kind' => 'part']), '2026-10-02', -2, null, 'sale');
        app()->forgetInstance(Company::CURRENT);
    }

    private function csv(string $text): string
    {
        $path = tempnam(sys_get_temp_dir(), 'lark').'.csv';
        file_put_contents($path, $text);

        return $path;
    }

    public function test_the_lark_xlsx_is_checked_row_by_row_and_nothing_is_written_with_errors(): void
    {
        // Lark-style headers, no Jenis: hrn 12 = HRN12 (blank cells keep its values), a new part without a buy price,
        // buy above sell, a code twice, a word for a price and stock on a service, a blank row
        $this->artisan('golive:import-items', ['file' => base_path('tests/fixtures/lark-items.xlsx'), '--company' => 'ws', '--apply' => true])
            ->expectsOutputToContain('Kode sama dengan baris 3.')
            ->expectsOutputToContain('Harga jual bukan angka positif: "seratus".')
            ->expectsOutputToContain('Jasa tidak punya stok: kosongkan Stok fisik.')
            ->expectsOutputToContain('Harga beli lebih tinggi dari harga jual')
            ->expectsOutputToContain('Tanpa harga beli: stok masuk dengan HPP Rp 0')
            ->expectsOutputToContain('5 baris: 3 baru, 1 diubah, 1 sama')
            ->expectsOutputToContain('2 error, 2 perlu dicek.')
            ->assertFailed();
        $this->assertSame(3, Item::withoutGlobalScopes()->count()); // only setUp's
        $this->assertSame(10.0, $this->oli->onHand());
    }

    public function test_a_dry_run_writes_nothing_and_apply_creates_updates_and_counts_once(): void
    {
        $file = $this->csv("\xEF\xBB\xBFKode;Nama;Harga beli;Harga jual;Stok fisik\nHRN 12;;;3.500;7\nBR-BAUT;\"Baut; 10\";500;1.000;40\nBR-MINUS;;;;-2\n");

        $this->artisan('golive:import-items', ['file' => $file, '--company' => 'WS', '--date' => '2026-10-29'])
            ->expectsOutputToContain('Stok sistem minus (-2): isi hasil hitung fisik.')
            ->expectsOutputToContain('3 baris: 1 baru, 1 diubah, 1 sama, 2 stok disesuaikan per 2026-10-29')
            ->expectsOutputToContain('Uji coba saja')->assertSuccessful();
        $this->assertSame(3, Item::withoutGlobalScopes()->count());

        $this->artisan('golive:import-items', ['file' => $file, '--company' => 'WS', '--date' => '2026-10-29', '--apply' => true])
            ->expectsOutputToContain('Tersimpan: 1 barang baru, 1 diubah, 2 stok disesuaikan per 29 Okt 2026.')->assertSuccessful();
        $baut = Item::withoutGlobalScopes()->where('code', 'BR-BAUT')->sole();
        $this->assertSame(['Baut; 10', $this->ws->id, 'part'], [$baut->name, $baut->company_id, $baut->kind]);
        $this->assertSame([40.0, 500.0], [$baut->onHand(), $baut->averageCost()]);
        $this->assertSame([7.0, 3500.0], [$this->oli->onHand(), $this->oli->fresh()->sell_price]);
        $this->assertStringStartsWith('Impor Lark ', StockMovement::where('item_id', $baut->id)->sole()->note);

        $this->artisan('golive:import-items', ['file' => $file, '--company' => 'WS', '--date' => '2026-10-29', '--apply' => true])
            ->expectsOutputToContain('Tersimpan: 0 barang baru, 0 diubah, 0 stok disesuaikan')->assertSuccessful();
        $this->assertSame(4, StockMovement::count()); // setUp's two + the first apply's two, none from the re-run
    }

    public function test_it_sets_the_purchase_unit(): void
    {
        $file = $this->csv("Kode;Nama;Harga beli;Satuan beli;Isi\nBR-COLA;Cola;4000;Dus;24\nBR-AQUA;Aqua;2000;pak;1\n");
        $this->artisan('golive:import-items', ['file' => $file, '--company' => 'WS'])
            ->expectsOutputToContain('Isi per satuan beli harus lebih dari 1 untuk satuan beli "pak".')->assertFailed();

        $file = $this->csv("Kode;Nama;Harga beli;Satuan beli;Isi\nBR-COLA;Cola;4000;Dus;24\n");
        $this->artisan('golive:import-items', ['file' => $file, '--company' => 'WS', '--apply' => true])->assertSuccessful();
        $cola = Item::withoutGlobalScopes()->where('code', 'BR-COLA')->sole();
        $this->assertSame(['dus', 24.0, 4000.0], [$cola->pack_unit, $cola->pack_size, $cola->buy_price]);
    }

    public function test_a_row_marked_to_count_needs_its_count(): void
    {
        $file = $this->csv("Kode;Nama;Stok fisik;Perlu dihitung\nHRN 12;;;Ya\nBR-BAUT;Baut;;\n");
        $this->artisan('golive:import-items', ['file' => $file, '--company' => 'WS'])
            ->expectsOutputToContain('Perlu dihitung, tapi Stok fisik kosong')->assertFailed();

        $file = $this->csv("Kode;Nama;Stok fisik;Perlu dihitung\nHRN 12;;0;Ya\nBR-BAUT;Baut;;\n");
        $this->artisan('golive:import-items', ['file' => $file, '--company' => 'WS'])->assertSuccessful();
    }

    public function test_it_refuses_a_wrong_company_date_file_or_sheet(): void
    {
        $file = $this->csv("Kode\nBR-1\n");
        $this->artisan('golive:import-items', ['file' => $file, '--company' => 'HL'])->expectsOutputToContain('--company=WS')->assertFailed();
        $this->artisan('golive:import-items', ['file' => $file, '--company' => 'WS', '--date' => '2026-10-31'])->expectsOutputToContain('masa depan')->assertFailed();
        $this->artisan('golive:import-items', ['file' => '/nope.xlsx', '--company' => 'WS'])->expectsOutputToContain('tidak ada')->assertFailed();
        $this->artisan('golive:import-items', ['file' => $this->csv("Nama\nOli\n"), '--company' => 'WS'])->expectsOutputToContain('Kolom Kode tidak ditemukan')->assertFailed();
        $broken = tempnam(sys_get_temp_dir(), 'bad').'.xlsx';
        file_put_contents($broken, 'not a zip');
        $this->artisan('golive:import-items', ['file' => $broken, '--company' => 'WS'])->expectsOutputToContain('bukan Excel')->assertFailed();
    }
}
