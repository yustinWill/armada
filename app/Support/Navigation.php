<?php

namespace App\Support;

use App\Models\Company;
use App\Models\User;
use Illuminate\Support\Facades\Route;

/**
 * The top-bar menu of a company: [label, route name, old /app slug, route parameters]. An item whose new page
 * exists links to it; the rest still open the old Filament page (/app/...) until they move, so nothing disappears
 * during the switch to the new UI.
 */
class Navigation
{
    private const MENUS = [
        Company::HAULING => [
            'Harian' => [['Surat Tugas & Ritase', 'hauling.trips.index', 'surat-tugas'], ['Klaim Solar', 'hauling.fuel-claims.index', 'klaim-solar'], ['Biaya Lain', 'hauling.expenses.index', 'biaya']],
            'Periode' => [['Slip Sopir', 'hauling.slips.index', 'slip-sopir'], ['Settlement Mitra', 'hauling.settlements.index', 'settlement-mitra'], ['Tagihan Pelanggan', 'hauling.invoices.index', 'tagihan']],
            'Laporan' => [['Laba per Truk', 'hauling.reports.show', 'laba-truk', ['report' => 'laba-truk']], ['Sopir', 'hauling.reports.show', 'laporan-sopir', ['report' => 'sopir']], ['Rute', 'hauling.reports.show', 'laporan-rute', ['report' => 'rute']]],
            'Master' => [['Truk', 'hauling.trucks.index', 'truk'], ['Rute & Upah', 'hauling.routes.index', 'rute'], ['Pit & Pelabuhan', 'hauling.places.index', 'pit-pelabuhan'], ['Tarif Pelanggan', 'hauling.rates.index', 'tarif'], ['Kontak', 'shared.contacts.index', 'kontak']],
            'Pengaturan' => [['Pengaturan Hauling', 'hauling.settings', 'pengaturan-hauling'], ['Periode', 'shared.periods.index', 'periode']],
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

    /**
     * The menu for the user's role: an item whose page the role may not open is left out, and so is an empty group.
     *
     * @return array<int, array{group: string, items: array<int, array{label: string, href: string, legacy: bool}>}>
     */
    public static function for(Company $company, ?User $user = null): array
    {
        return collect(self::MENUS[$company->code] ?? [])->map(fn ($items, $group) => [
            'group' => $group,
            'items' => collect($items)->filter(fn ($i) => ! $user || ! $i[1] || ! Route::has($i[1]) || Access::allowsRoute($user, $company, $i[1]))->map(fn ($i) => [
                'label' => $i[0],
                'href' => $i[1] && Route::has($i[1]) ? route($i[1], ['company' => $company->code] + ($i[3] ?? [])) : url("/app/{$company->code}/{$i[2]}"),
                'legacy' => ! ($i[1] && Route::has($i[1])),
            ])->values()->all(),
        ])->filter(fn ($g) => $g['items'])->values()->all();
    }
}
