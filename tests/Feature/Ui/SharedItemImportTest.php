<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Item;
use App\Models\StockMovement;
use App\Models\User;
use App\Services\Stock;
use App\Support\Spreadsheet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Impor Barang & Stok: template out, the same sheet back in, checked row by row, then applied. */
class SharedItemImportTest extends TestCase
{
    use RefreshDatabase;

    private Company $ws;

    private Item $oli;

    private User $kepala;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-10-30 09:00');
        $this->ws = Company::create(['code' => 'WS', 'name' => 'Bengkel WSTA', 'short' => 'Bengkel']);
        Company::create(['code' => 'KT', 'name' => 'Kantin', 'short' => 'Kantin']);
        $this->oli = Item::create(['company_id' => $this->ws->id, 'code' => 'HRN12', 'name' => 'Oli', 'kind' => 'part', 'unit' => 'ltr', 'buy_price' => 1000, 'sell_price' => 3000]);
        Item::create(['company_id' => $this->ws->id, 'code' => 'SV-1', 'name' => 'Servis rem', 'kind' => 'service', 'sell_price' => 100000]);
        Stock::post($this->oli, '2026-10-01', 10, 1000, 'opening');
        Stock::post(Item::create(['company_id' => $this->ws->id, 'code' => 'BR-MINUS', 'name' => 'Terjual lebih', 'kind' => 'part']), '2026-10-02', -2, null, 'sale');
        $this->kepala = User::create(['name' => 'Kepala Bengkel', 'email' => 'ws@test', 'password' => 'secret']);
        $this->kepala->companies()->attach($this->ws, ['role' => 'kepala']);
        $this->actingAs($this->kepala);
    }

    private function xlsx(array $rows): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'imp');
        file_put_contents($path, Spreadsheet::write('Barang', $rows));

        return new UploadedFile($path, 'barang.xlsx', null, null, true);
    }

    public function test_the_template_is_the_current_items_and_imports_back_unchanged(): void
    {
        $response = $this->get('/WS/barang/impor/template')->assertOk();
        $path = tempnam(sys_get_temp_dir(), 'tpl');
        file_put_contents($path, $response->getContent());
        $rows = array_values(Spreadsheet::read($path, 'xlsx'));
        $this->assertSame(['Kode', 'Nama', 'Jenis', 'Satuan', 'Harga beli', 'Harga jual', 'Stok minimum', 'Stok fisik'], $rows[0]);
        $this->assertSame(['BR-MINUS', 'Terjual lebih', 'Suku cadang', 'pcs', 0.0, 0.0, 0.0, -2.0], $rows[1]);
        $this->assertSame(['HRN12', 'Oli', 'Suku cadang', 'ltr', 1000.0, 3000.0, 0.0, 10.0], $rows[2]);

        // unchanged, it checks clean; the minus stock asks for a count
        $this->post('/WS/barang/impor', ['file' => $this->xlsx($rows), 'date' => '2026-10-30'])->assertInertia(fn (Page $p) => $p
            ->component('shared/items/import')->where('result.errors', 0)->where('result.rows', fn ($r) => collect($r)->pluck('action')->all() === ['same', 'same', 'same'])
            ->where('result.rows.0.warnings', ['Stok sistem minus (-2): isi hasil hitung fisik.']));
        $rows[2][7] = -1;
        $this->post('/WS/barang/impor', ['file' => $this->xlsx($rows), 'date' => '2026-10-30'])->assertInertia(fn (Page $p) => $p
            ->where('result.rows.1.errors', ['Stok fisik tidak boleh minus.']));
    }

    public function test_rows_are_checked_before_anything_is_written(): void
    {
        $file = $this->xlsx([
            ['Kode Barang', 'Nama Barang', 'Satuan', 'Harga Beli', 'Harga Jual', 'Stok'],     // Lark-style headers, no Jenis
            ['hrn 12', null, null, null, 'Rp 3.500', 12],          // matches HRN12; blank cells keep the item's values
            ['BR-BAUT', 'Baut 10', 'Pcs', null, '1.250,50', 40],   // new part, no buy price
            ['KT-COLA', 'Cola', 'pcs', 8000, 4300, null],          // buy above sell
            ['BR-BAUT', 'Lagi', null, null, null, null],           // same code twice
            ['SV-1', null, null, null, 'seratus', 2],              // not a number, and a service has no stock
            [null, null, null, null, null, null],                  // blank row: skipped
        ]);

        $this->post('/WS/barang/impor', ['file' => $file, 'date' => '2026-10-30'])->assertInertia(fn (Page $p) => $p->component('shared/items/import')
            ->where('result.errors', 2)->where('result.warnings', 2)->has('result.rows', 5)
            ->where('result.rows.0', fn ($r) => $r['line'] === 2 && $r['action'] === 'update' && $r['itemId'] === $this->oli->id && $r['name'] === 'Oli'
                && $r['sell_price'] == 3500 && $r['buy_price'] == 1000 && $r['diff'] == 2 && $r['changes'] === ['Harga jual'])
            ->where('result.rows.1', fn ($r) => $r['action'] === 'new' && $r['kind'] === 'part' && $r['unit'] === 'pcs' && $r['sell_price'] == 1250.5
                && $r['warnings'] === ['Tanpa harga beli: stok masuk dengan HPP Rp 0 sampai ada pembelian.'])
            ->where('result.rows.2.warnings.0', 'Harga beli lebih tinggi dari harga jual: harga beli per pak/dus sedangkan jual per pcs?')
            ->where('result.rows.3.errors', ['Kode sama dengan baris 3.'])
            ->where('result.rows.4.errors', ['Harga jual bukan angka positif: "seratus".', 'Jasa tidak punya stok: kosongkan Stok fisik.']));

        // asking to apply a file with errors only shows the check again
        $this->post('/WS/barang/impor', ['file' => $file, 'date' => '2026-10-30', 'apply' => 1])->assertInertia(fn (Page $p) => $p->where('result.errors', 2));
        $this->assertSame(3, Item::count());
        $this->assertSame(10.0, $this->oli->onHand());
    }

    public function test_a_clean_file_creates_updates_and_counts_and_importing_it_again_changes_nothing(): void
    {
        $rows = [['Kode', 'Nama', 'Harga beli', 'Harga jual', 'Stok fisik'], ['HRN 12', null, null, 3500, 7], ['BR-BAUT', 'Baut', 500, 1000, 40]];
        $this->post('/WS/barang/impor', ['file' => $this->xlsx($rows), 'date' => '2026-10-29', 'apply' => 1])
            ->assertRedirect('/WS/barang')->assertSessionHas('success', 'Impor selesai: 1 barang baru, 1 diubah, 2 stok disesuaikan per 29 Okt 2026.');

        $baut = Item::where('code', 'BR-BAUT')->sole();
        $this->assertSame([7.0, 3500.0], [$this->oli->onHand(), $this->oli->fresh()->sell_price]);
        $this->assertSame([40.0, 500.0], [$baut->onHand(), $baut->averageCost()]);
        $this->assertSame('Impor barang.xlsx', StockMovement::where('item_id', $baut->id)->sole()->note);

        $this->post('/WS/barang/impor', ['file' => $this->xlsx($rows), 'date' => '2026-10-29', 'apply' => 1])
            ->assertSessionHas('success', 'Impor selesai: 0 barang baru, 0 diubah, 0 stok disesuaikan per 29 Okt 2026.');
        $this->assertSame(4, StockMovement::count()); // the setUp two + this import's two
    }

    public function test_a_semicolon_csv_bad_files_and_who_may_import(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'csv');
        file_put_contents($path, "\xEF\xBB\xBFKode;Nama;Harga jual\nBR-9;\"Ring; piston\";2.500.000\n");
        $this->post('/WS/barang/impor', ['file' => new UploadedFile($path, 'barang.csv', null, null, true), 'date' => '2026-10-30'])
            ->assertInertia(fn (Page $p) => $p->where('result.rows.0.name', 'Ring; piston')->where('result.rows.0.sell_price', 2500000));
        $this->post('/WS/barang/impor', ['file' => $this->xlsx([['Nama'], ['Oli']]), 'date' => '2026-10-30'])
            ->assertInertia(fn (Page $p) => $p->where('result.missing', ['Kolom Kode tidak ditemukan di baris pertama.']));
        $this->post('/WS/barang/impor', ['file' => UploadedFile::fake()->create('barang.xlsx', 1), 'date' => '2026-10-30'])->assertSessionHasErrors('file');
        $this->post('/WS/barang/impor', ['file' => UploadedFile::fake()->create('barang.pdf', 1), 'date' => '2026-10-30'])->assertSessionHasErrors('file');
        $this->post('/WS/barang/impor', ['file' => $this->xlsx([['Kode']]), 'date' => '2026-10-31'])->assertSessionHasErrors('date');

        $admin = User::create(['name' => 'Admin', 'email' => 'a@test', 'password' => 'x']);
        $admin->companies()->attach($this->ws, ['role' => 'admin']);
        $this->actingAs($admin)->get('/WS/barang/impor')->assertForbidden();
        $this->actingAs($this->kepala)->get('/WS/barang/impor')->assertInertia(fn (Page $p) => $p->component('shared/items/import')->where('result', null));
        $this->get('/HL/barang/impor')->assertNotFound();
    }
}
