<?php

namespace Tests\Feature;

use App\Services\LarkStockSheet;
use PHPUnit\Framework\TestCase;

/** The Bengkel/Kantin count sheet from Lark (user, 2026-11-04): Lark's stock formula, and what gets marked to count. */
class LarkStockSheetTest extends TestCase
{
    private function base(array $stock, array $purchases, array $sales, array $items): array
    {
        $rows = fn (array $list, string $qty) => array_map(fn ($r) => ['Kode Barang' => $r[0], $qty => $r[1]], $list);

        return ['base' => 'test', 'tables' => [
            'Stock' => ['rows' => $rows($stock, 'Stock Barang Awal')], 'Purchase' => ['rows' => $rows($purchases, 'QTY')],
            'Perhitungan Sales' => ['rows' => $rows($sales, 'QTY')],
            'Master Barang' => ['rows' => array_map(fn ($c, $n) => ['Kode Barang' => $c, 'Nama Barang' => $n], array_keys($items), $items)],
            'Master Harga Barang' => ['rows' => [['Kode Barang' => 'BR-OK', 'Harga Beli' => 900, 'Harga Jual' => 1000, 'Stock Minimum' => 2]]],
        ]];
    }

    public function test_lark_stock_is_rolled_forward_and_the_untrustworthy_ones_are_marked(): void
    {
        $items = ['BR-OK' => 'Oli', 'BR-MINUS' => 'Baut', 'BR-NEW' => 'Kabel', 'BR-JUMP' => 'Ban', 'SV-SERVIS' => 'SERVIS REM'];
        $previous = $this->base([['BR-OK', 10], ['BR-JUMP', 5]], [], [], $items);
        $latest = $this->base(
            [['BR-OK', 10], ['BR-MINUS', 1], ['BR-JUMP', 8]],
            [['BR-OK', 4], ['BR-NEW', 3]],
            [['BR-OK', 6], ['BR-MINUS', 3], ['SV-SERVIS', 1], ['SERVIS REM', 1]],
            $items,
        );
        $rows = collect(LarkStockSheet::rows($latest, $previous))->keyBy('Kode');

        // Stock Akhir = Stock Barang Awal + Purchase − Sales, and a clean item keeps it as its count
        $this->assertSame([8.0, null, 'Oli', 900], [$rows['BR-OK']['Stok fisik'], $rows['BR-OK']['Perlu dihitung'], $rows['BR-OK']['Nama'], $rows['BR-OK']['Harga beli']]);

        $why = fn ($code) => $rows[$code]['Alasan'];
        $this->assertStringContainsString('stok Lark minus', $why('BR-MINUS'));
        $this->assertStringContainsString('tak ada di tabel Stock', $why('BR-NEW'));
        $this->assertStringContainsString('awal periode ≠ akhir periode lalu', $why('BR-JUMP')); // closed 5, reopened 8
        $this->assertStringContainsString('namanya sama dengan SV-SERVIS', $why('SERVIS REM')); // a name typed as a code
        foreach (['BR-MINUS', 'BR-NEW', 'BR-JUMP', 'SERVIS REM'] as $marked) {
            $this->assertSame(['Ya', null], [$rows[$marked]['Perlu dihitung'], $rows[$marked]['Stok fisik']], "{$marked}: counted, not imported from Lark");
        }

        // a service has no stock and is never marked for it
        $this->assertSame([null, null], [$rows['SV-SERVIS']['Stok fisik'], $rows['SV-SERVIS']['Perlu dihitung']]);
        $this->assertSame('Ya', LarkStockSheet::rows($latest, $previous)[0]['Perlu dihitung'], 'marked items come first');
    }
}
