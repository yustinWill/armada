<?php

namespace App\Support;

use App\Models\Company;
use App\Models\User;
use Illuminate\Support\Facades\Route;

/**
 * The top-bar menu of a company: [label, route name, route parameters], filtered to what the user's role may open.
 */
class Navigation
{
    private const MENUS = [
        Company::HAULING => [
            'Harian' => [['Status Truk', 'hauling.trucks.status'], ['Surat Tugas & Ritase', 'hauling.trips.index'], ['Klaim Solar', 'hauling.fuel-claims.index'], ['Biaya Lain', 'hauling.expenses.index']],
            'Periode' => [['Slip Sopir', 'hauling.slips.index'], ['Settlement Mitra', 'hauling.settlements.index'], ['Tagihan Pelanggan', 'hauling.invoices.index'], ['Gaji Karyawan', 'shared.payroll.index']],
            'Laporan' => [['Laba per Truk', 'hauling.reports.show', ['report' => 'laba-truk']], ['Sopir', 'hauling.reports.show', ['report' => 'sopir']], ['Rute', 'hauling.reports.show', ['report' => 'rute']]],
            'Master' => [['Truk', 'hauling.trucks.index'], ['Rute & Upah', 'hauling.routes.index'], ['Pit & Pelabuhan', 'hauling.places.index'], ['Tarif Pelanggan', 'hauling.rates.index'], ['Kontak', 'shared.contacts.index']],
            'Pengaturan' => [['Pengaturan Hauling', 'hauling.settings'], ['Periode', 'shared.periods.index']],
        ],
        Company::WORKSHOP => [
            'Harian' => [['Work Order', 'workshop.work-orders.index'], ['Papan Mekanik', 'workshop.board.index']],
            'Persediaan' => [['Barang & Stok', 'shared.items.index'], ['Pembelian', 'shared.purchases.index'], ['Stok Opname', 'shared.opnames.index']],
            'Periode' => [['Komisi Mekanik', 'workshop.commissions.index'], ['Gaji Karyawan', 'shared.payroll.index'], ['Piutang', 'workshop.receivables.index'], ['Hutang', 'shared.payables.index'], ['Biaya Operasional', 'shared.costs.index']],
            'Master' => [['Kendaraan', 'workshop.vehicles.index'], ['Mekanik', 'workshop.mechanics.index'], ['Kontak', 'shared.contacts.index']],
            'Pengaturan' => [['Periode', 'shared.periods.index']],
        ],
        Company::KANTIN => [
            'Harian' => [['Kasir', 'kantin.kasir.index'], ['Penjualan', 'kantin.sales.index']],
            'Persediaan' => [['Barang & Stok', 'shared.items.index'], ['Pembelian', 'shared.purchases.index'], ['Stok Opname', 'shared.opnames.index']],
            'Periode' => [['Gaji Karyawan', 'shared.payroll.index'], ['Hutang', 'shared.payables.index'], ['Biaya Operasional', 'shared.costs.index']],
            'Laporan' => [['Siapa Berutang', 'kantin.debts.index'], ['Laba Rugi', 'kantin.profit.index']],
            'Master' => [['Kontak', 'shared.contacts.index']],
            'Pengaturan' => [['Periode', 'shared.periods.index']],
        ],
    ];

    /**
     * The menu for the user's role: an item whose page the role may not open is left out, and so is an empty group.
     *
     * @return array<int, array{group: string, items: array<int, array{label: string, href: string}>}>
     */
    public static function for(Company $company, ?User $user = null): array
    {
        return collect(self::MENUS[$company->code] ?? [])->map(fn ($items, $group) => [
            'group' => $group,
            'items' => collect($items)->filter(fn ($i) => ! $user || Access::allowsRoute($user, $company, $i[1]))->map(fn ($i) => [
                'label' => $i[0],
                'href' => route($i[1], ['company' => $company->code] + ($i[2] ?? [])),
            ])->values()->all(),
        ])->filter(fn ($g) => $g['items'])->values()->all();
    }
}
