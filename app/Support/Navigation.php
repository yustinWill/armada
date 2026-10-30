<?php

namespace App\Support;

use App\Models\Company;
use Illuminate\Support\Facades\Route;

/**
 * The top-bar menu of a company. An item whose new page exists links to it; the rest still open the old Filament
 * page (/app/...) until they move, so nothing disappears during the switch to the new UI.
 */
class Navigation
{
    private const MENUS = [
        Company::HAULING => [
            'Harian' => [['Surat Tugas & Ritase', 'hauling.trips.index', 'surat-tugas'], ['Klaim Solar', null, 'klaim-solar'], ['Biaya Lain', null, 'biaya']],
            'Periode' => [['Slip Sopir', null, 'slip-sopir'], ['Settlement Mitra', null, 'settlement-mitra'], ['Tagihan Pelanggan', null, 'tagihan']],
            'Laporan' => [['Laba per Truk', null, 'laba-truk'], ['Sopir', null, 'laporan-sopir'], ['Rute', null, 'laporan-rute']],
            'Master' => [['Truk', null, 'truk'], ['Rute & Upah', null, 'rute'], ['Pit & Pelabuhan', null, 'pit-pelabuhan'], ['Tarif Pelanggan', null, 'tarif'], ['Kontak', 'shared.contacts.index', 'kontak']],
            'Pengaturan' => [['Pengaturan Hauling', null, 'pengaturan-hauling'], ['Periode', 'shared.periods.index', 'periode']],
        ],
        Company::WORKSHOP => [
            'Harian' => [['Work Order', 'workshop.work-orders.index', 'work-order'], ['Papan Mekanik', 'workshop.board.index', 'papan-mekanik']],
            'Persediaan' => [['Barang & Stok', 'shared.items.index', 'barang'], ['Pembelian', 'shared.purchases.index', 'pembelian'], ['Stok Opname', 'workshop.opnames.index', 'stok-opname']],
            'Periode' => [['Komisi Mekanik', 'workshop.commissions.index', 'komisi'], ['Piutang', 'workshop.receivables.index', 'piutang']],
            'Master' => [['Kendaraan', 'workshop.vehicles.index', 'kendaraan'], ['Mekanik', 'workshop.mechanics.index', 'mekanik'], ['Kontak', 'shared.contacts.index', 'kontak']],
            'Pengaturan' => [['Periode', 'shared.periods.index', 'periode']],
        ],
        Company::KANTIN => [
            'Harian' => [['Kasir', 'kantin.kasir.index', 'kasir'], ['Penjualan', 'kantin.sales.index', 'penjualan']],
            'Persediaan' => [['Barang & Stok', 'shared.items.index', 'barang'], ['Pembelian', 'shared.purchases.index', 'pembelian']],
            'Laporan' => [['Siapa Berutang', 'kantin.debts.index', 'siapa-berutang'], ['Laba Rugi', 'kantin.profit.index', 'laba-rugi']],
            'Master' => [['Kontak', 'shared.contacts.index', 'kontak']],
            'Pengaturan' => [['Periode', 'shared.periods.index', 'periode']],
        ],
    ];

    /** @return array<int, array{group: string, items: array<int, array{label: string, href: string, legacy: bool}>}> */
    public static function for(Company $company): array
    {
        return collect(self::MENUS[$company->code] ?? [])->map(fn ($items, $group) => [
            'group' => $group,
            'items' => collect($items)->map(fn ($i) => [
                'label' => $i[0],
                'href' => $i[1] && Route::has($i[1]) ? route($i[1], ['company' => $company->code]) : url("/app/{$company->code}/{$i[2]}"),
                'legacy' => ! ($i[1] && Route::has($i[1])),
            ])->all(),
        ])->values()->all();
    }
}
