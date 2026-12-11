<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Expense;
use App\Models\Hauling\Truck;
use App\Models\Kantin\Sale;
use App\Models\Purchase;
use App\Models\Shared\Employee;
use App\Models\StockMovement;
use App\Models\User;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Services\LarkOpening;
use App\Services\Owner\Figures;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\PendingCommand;
use Tests\TestCase;

/** Open balances from Lark (user, 2026-11-04), on bases shaped like the real Workshop and Kantin extracts. */
class LarkOpeningTest extends TestCase
{
    use RefreshDatabase;

    private array $files;

    private string $staff;

    protected function setUp(): void
    {
        parent::setUp();
        Company::create(['code' => 'WS', 'name' => 'Bengkel WSTA', 'short' => 'Bengkel']);
        Company::create(['code' => 'KT', 'name' => 'Kantin', 'short' => 'Kantin']);
        $hl = Company::create(['code' => 'HL', 'name' => 'Armada Hauling', 'short' => 'Hauling']);
        Truck::create(['company_id' => $hl->id, 'code' => 'SEM 169', 'active' => true]);
        Truck::create(['company_id' => $hl->id, 'code' => 'HRN 12', 'active' => true]);
        User::create(['name' => 'Owner', 'email' => 'o@test', 'password' => 'x']);

        $this->files = array_map(fn ($b) => $this->file($b), [$this->october(), $this->september(), $this->kantin([['id' => 'k1', 'SALES INVOICE' => '652', 'Tanggal' => '2026-10-02', 'Kode Costumer' => 'D-WYD', 'Kode Barang' => 'BR-TEH', 'QTY' => 2, 'Harga Service' => null, 'Jenis Pembayaran' => null]], [['id' => 'p1', 'SALES INVOICE' => '652']]), $this->kantin([], [])]);
        $this->staff = $this->sheet("Kode;Nama;Gaji pokok;Perusahaan\nKM-TNG;TONANG;4500000;WS\nWR-RDH;RIDHO;2.000.000;kt\n");
    }

    private function file(array $base): string
    {
        $file = tempnam(sys_get_temp_dir(), 'lark').'.json';
        file_put_contents($file, json_encode($base));

        return $file;
    }

    private function sheet(string $text): string
    {
        $file = tempnam(sys_get_temp_dir(), 'gaji').'.csv';
        file_put_contents($file, $text);

        return $file;
    }

    private function sale(string $id, string $invoice, ?string $vehicle, string $item, float $qty, ?float $typed = null, ?string $date = '2026-10-04'): array
    {
        return ['id' => $id, 'SALES INVOICE' => $invoice, 'Kode Mobil' => $vehicle, 'Kode Barang' => $item, 'QTY' => $qty, 'Harga Service' => $typed, 'Tanggal' => $date, 'Tanggal Keluar' => $date, 'Tanggal Masuk' => $date, 'Tanggal Jatuh Tempo' => null, 'Jenis Pembayaran' => 'hutang'];
    }

    private function base(string $name, array $sales, array $piutang, array $purchases, array $hutang, array $paidHutang = []): array
    {
        return ['base' => $name, 'tables' => [
            'Perhitungan Sales' => ['rows' => $sales], 'Piutang costumer' => ['rows' => $piutang], 'Pembayaran Piutang' => ['rows' => [['id' => 'x', 'Sales Invoice' => null, 'Nominal Bayar' => null]]],
            'Purchase' => ['rows' => $purchases], 'Hutang Supplier' => ['rows' => $hutang], 'pembayaran Hutang' => ['rows' => $paidHutang],
            'Master Harga Barang' => ['rows' => [['Kode Barang' => 'BR-OLI', 'Harga Jual' => 1000], ['Kode Barang' => 'SV-LAS', 'Harga Jual' => null]]],
            'Master Mobil' => ['rows' => [['Kode Mobil' => 'SEM-169', 'Nama Costumer' => 'WSTA', 'No HP' => null], ['Kode Mobil' => 'HRN 12', 'Nama Costumer' => 'UTUT', 'No HP' => null], ['Kode Mobil' => 'RTA 15', 'Nama Costumer' => 'HEPPY', 'No HP' => '0812']]],
            'Master Costumer' => ['rows' => [['Kode Costumer' => 'CS-UTT', 'Nama Costumer' => 'UTUT', 'No HP' => null], ['Kode Costumer' => 'CS-HPY', 'Nama Costumer' => 'HEPPY', 'No HP' => null]]],
            'Master Supplier' => ['rows' => [['Kode Supplier' => 'S-WSB', 'Nama Supplier' => 'WSB', 'No HP' => null], ['Kode Supplier' => 'S-NEW', 'Nama Supplier' => 'BARU', 'No HP' => null]]],
            'Master Karyawan' => ['rows' => [['Kode Karyawan' => 'MK-PLS', 'Nama Karyawan' => 'PAULUS', 'No HP' => null], ['Kode Karyawan' => 'A-NSA', 'Nama Karyawan' => 'NESSA', 'No HP' => null], ['Kode Karyawan' => 'D-BDI', 'Nama Karyawan' => 'BUDI', 'No HP' => null]]],
        ]];
    }

    private function purchase(string $id, string $no, float $total, string $date = '2026-10-05', ?string $pay = 'Hutang'): array
    {
        return ['id' => $id, 'NO INVOICE' => $no, 'Kode Supplier' => 'S-WSB', 'QTY' => 1, 'Harga Beli' => $total, 'Tanggal Pembelian' => $date, 'Tanggal Jatuh Tempo' => null, 'Jenis Pembayaran' => $pay];
    }

    /** TA-1 is on a fleet truck with a typed service price, TA-2 on two vehicles of two payers, TA-3 is an outside customer's. */
    private function october(): array
    {
        return $this->base('Workshop Oktober', [
            $this->sale('a', 'TA-1', 'SEM-169', 'BR-OLI', 2), ['Kode Mekanik' => ['BUDI', 'PERDY']] + $this->sale('b', 'TA-1', 'SEM-169', 'SV-LAS', 1, 800),
            $this->sale('c', 'TA-2', 'SEM-169', 'BR-OLI', 1), $this->sale('d', 'TA-2', 'HRN 12', 'BR-OLI', 3),
            $this->sale('e', 'TA-3', 'RTA 15', 'BR-OLI', 1), $this->sale('f', 'TA-9', null, 'BR-OLI', 0, null, null),
        ], [
            ['id' => 'r0', 'SALES INVOICE' => 'TA-0', 'Tanggal Sales' => null], ['id' => 'r1', 'SALES INVOICE' => 'TA-1', 'Tanggal Sales' => null],
            ['id' => 'r2', 'SALES INVOICE' => 'TA-2', 'Tanggal Sales' => null], ['id' => 'r3', 'SALES INVOICE' => 'TA-3', 'Tanggal Sales' => null],
            ['id' => 'r9', 'SALES INVOICE' => 'TA-9', 'Tanggal Sales' => null], // an empty Lark row: nothing owed
        ], [
            $this->purchase('p1', 'INV-OKT', 5000), $this->purchase('p2', 'INV-NODATE', 700, ''), $this->purchase('p3', 'INV-UNLISTED', 900),
        ], [
            ['id' => 'h1', 'NO INVOICE' => 'INV-OKT'], ['id' => 'h2', 'NO INVOICE' => 'INV-SEP'], ['id' => 'h3', 'NO INVOICE' => 'INV-NODATE'],
        ]);
    }

    /** TA-0 and INV-SEP are carried into October without their lines; INV-SEP is part-paid. */
    private function september(): array
    {
        return $this->base('Workshop September', [$this->sale('s', 'TA-0', 'SEM-169', 'BR-OLI', 4, null, '2026-09-20')], [['id' => 'r0', 'SALES INVOICE' => 'TA-0']],
            [$this->purchase('sp', 'INV-SEP', 2000, '2026-09-20')], [['id' => 'h2', 'NO INVOICE' => 'INV-SEP']],
            [['id' => 'py', 'NO INVOICE' => 'INV-SEP', 'Nominal Bayar' => 500]]);
    }

    private function kantin(array $sales, array $piutang): array
    {
        $base = $this->base('Kantin', $sales, $piutang, [], []);
        $base['tables']['Master Harga Barang']['rows'][] = ['Kode Barang' => 'BR-TEH', 'Harga Jual' => 2500];
        $base['tables']['Master Costumer']['rows'][] = ['Kode Costumer' => 'D-WYD', 'Nama Costumer' => 'WAYAN', 'No HP' => null];

        return $base;
    }

    private function import(array $files, string $staff, bool $apply = true): PendingCommand
    {
        return $this->artisan('golive:import-lark-opening', ['bengkel' => $files[0], 'bengkel-before' => $files[1], 'kantin' => $files[2], 'kantin-before' => $files[3], '--staff' => $staff, '--apply' => $apply]);
    }

    public function test_a_dry_run_writes_nothing(): void
    {
        $this->import($this->files, $this->staff, false)->assertSuccessful();
        $this->assertSame(0, WorkOrder::withoutGlobalScopes()->count() + Purchase::withoutGlobalScopes()->count());
    }

    public function test_open_balances_load_without_stock_expenses_or_sales_and_a_rerun_adds_nothing(): void
    {
        $this->import($this->files, $this->staff)->assertSuccessful();

        $wo = WorkOrder::withoutGlobalScopes()->with('vehicle', 'contact')->get()->keyBy('number');
        $this->assertEqualsCanonicalizing(['TA-0', 'TA-1', 'TA-2/1', 'TA-2/2', 'TA-3'], $wo->keys()->all());
        $this->assertSame(4000.0, $wo['TA-0']->total); // carried: its lines came from September
        $this->assertSame(2800.0, $wo['TA-1']->total); // the typed service price counts
        $this->assertNull($wo['TA-1']->contact_id); // the fleet owes as Armada Hauling
        $this->assertSame(['SEM 169', 'internal', 'hauling'], [$wo['TA-1']->vehicle->code, $wo['TA-1']->vehicle->type, $wo['TA-1']->billing]);
        $this->assertSame(['CS-UTT', 3000.0], [$wo['TA-2/2']->contact->code, $wo['TA-2/2']->total]); // Lark's Master Mobil decides who owes
        $this->assertSame(['CS-HPY', 'external'], [$wo['TA-3']->contact->code, $wo['TA-3']->vehicle->type]);
        $this->assertSame('2026-11-03', $wo['TA-3']->due_on->toDateString());

        $bought = Purchase::withoutGlobalScopes()->with('contact')->get()->keyBy('supplier_invoice');
        $this->assertEqualsCanonicalizing(['INV-OKT', 'INV-SEP', 'INV-NODATE'], $bought->keys()->all());
        $this->assertSame(1500.0, $bought['INV-SEP']->total); // what is left, paid in September
        $this->assertSame(['S-WSB', '2026-10-05'], [$bought['INV-NODATE']->contact->code, $bought['INV-NODATE']->date->toDateString()]);

        $sale = Sale::withoutGlobalScopes()->with('contact')->sole();
        $this->assertSame(['LARK-652', 5000.0, 'D-WYD', 'credit'], [$sale->number, $sale->total, $sale->contact->code, $sale->payment]);

        $this->assertSame(0, StockMovement::count() + Expense::withoutGlobalScopes()->count());
        $this->assertEqualsCanonicalizing([['KM-TNG', 4500000.0], ['WR-RDH', 2000000.0]], Employee::withoutGlobalScopes()->with('contact')->get()->map(fn ($e) => [$e->contact->code, $e->base_pay])->all());

        // a job's payments are armada's now: the next run leaves it alone
        $wo['TA-3']->receipts()->create(['date' => '2026-11-04', 'amount' => 1000]);
        $this->import($this->files, $this->staff)->assertSuccessful();
        $this->assertSame(5, WorkOrder::withoutGlobalScopes()->count());
        $this->assertSame(3, Purchase::withoutGlobalScopes()->count());
    }

    public function test_an_opening_balance_is_no_sale_of_its_period(): void
    {
        $this->import($this->files, $this->staff)->assertSuccessful();
        $ws = Company::where('code', 'WS')->sole();
        $ws->periods()->create(['code' => '2026-10-P1', 'name' => 'Okt periode 1', 'starts_on' => '2026-10-01', 'ends_on' => '2026-10-15']);

        $this->assertSame(0.0, (new Figures)->workshop('WS', '2026-10-P1')['sales']);
        $this->assertSame(11800.0, (float) (new Figures)->receivables()->where('company', 'WS')->sum('open'));
    }

    public function test_an_invoice_without_a_known_vehicle_is_billed_to_hauling_as_tanpa_plat(): void
    {
        $base = $this->october();
        $base['tables']['Perhitungan Sales']['rows'][] = $this->sale('g', 'TA-4', null, 'BR-OLI', 1);
        $base['tables']['Perhitungan Sales']['rows'][] = $this->sale('h', 'TA-5', 'RHM 09', 'BR-OLI', 1);
        $base['tables']['Piutang costumer']['rows'][] = ['id' => 'r4', 'SALES INVOICE' => 'TA-4', 'Tanggal Sales' => null];
        $base['tables']['Piutang costumer']['rows'][] = ['id' => 'r5', 'SALES INVOICE' => 'TA-5', 'Tanggal Sales' => null];
        $this->import([$this->file($base), ...array_slice($this->files, 1)], $this->staff)->assertSuccessful();

        $wo = WorkOrder::withoutGlobalScopes()->with('vehicle')->whereIn('number', ['TA-4', 'TA-5'])->get();
        $this->assertCount(2, $wo);
        foreach ($wo as $w) {
            $this->assertSame([LarkOpening::NO_PLATE, 'internal', null, 'hauling'], [$w->vehicle->code, $w->vehicle->type, $w->contact_id, $w->billing]);
        }
    }

    public function test_a_row_without_a_company_blocks_the_whole_load(): void
    {

        $this->import($this->files, $this->sheet("Kode;Nama;Gaji pokok;Perusahaan\nKM-TNG;TONANG;4500000;\n"))->assertFailed();
        $this->import($this->files, $this->sheet("Kode;Nama;Gaji pokok;Perusahaan\nKM-TNG;TONANG;1;WS\nKM-TNG;TONANG;1;KT\n"))->assertFailed();
        $this->assertSame(0, Employee::withoutGlobalScopes()->count());
    }

    public function test_an_invoice_worth_nothing_is_flagged_not_loaded(): void
    {
        [$receivables, , $problems] = LarkOpening::open($this->october(), $this->september());

        $this->assertNotContains('TA-9', array_column($receivables, 'invoice'));
        $this->assertContains('TA-9', array_column($problems, 1));
    }

    public function test_every_master_row_loads_even_without_an_open_balance(): void
    {
        $this->import($this->files, $this->staff)->assertSuccessful();
        $count = Contact::count() + Vehicle::withoutGlobalScopes()->count();

        $this->assertTrue(Contact::where('code', 'S-NEW')->value('is_supplier'));
        $this->assertTrue(Contact::where('code', 'CS-HPY')->value('is_customer'));
        $this->assertTrue(Contact::where('code', 'MK-PLS')->first()->is_mechanic);
        $this->assertTrue(Contact::where('code', 'MK-PLS')->first()->is_staff);
        $this->assertFalse(Contact::where('code', 'A-NSA')->first()->is_mechanic);
        $this->assertTrue(Contact::where('code', 'D-BDI')->first()->is_driver);
        $this->assertTrue(Contact::where('code', 'A-NSA')->first()->is_staff);
        $this->assertTrue(Contact::where('code', 'D-BDI')->first()->is_mechanic); // named by a job, by code
        $this->assertTrue(Contact::where('code', 'PERDY')->first()->is_mechanic); // named by a job, in no master
        $this->assertSame('internal', Vehicle::withoutGlobalScopes()->where('code', 'SEM 169')->value('type'));
        $this->assertSame('external', Vehicle::withoutGlobalScopes()->where('code', 'RTA 15')->value('type'));

        $this->import($this->files, $this->staff)->assertSuccessful();
        $this->assertSame($count, Contact::count() + Vehicle::withoutGlobalScopes()->count());
    }

    public function test_totals_are_lark_formula_beside_the_billed_ones(): void
    {
        $this->assertSame(['lark' => 7000.0, 'billed' => 7800.0, 'purchases' => 6600.0], LarkOpening::salesTotals($this->october()));
    }
}
