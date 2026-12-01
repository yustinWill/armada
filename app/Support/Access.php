<?php

namespace App\Support;

use App\Models\Company;
use App\Models\User;

/**
 * Who may do what, in one place (user, 2026-10-30: fixed roles, not an editable matrix).
 *
 * Roles: pemilik (owner, every company, everything), akuntan (every company, finance), and per company
 * kepala (approves, closes periods, masters), admin (daily entry), kasir (the kantin cashier).
 * Every company route maps to one ability: GET routes are "view" and writes "entry" unless listed below,
 * so a new page is safe by default. Tests fail on a route whose ability is unknown.
 */
class Access
{
    public const ROLES = [
        'owner' => 'Pemilik', 'accountant' => 'Akuntan', 'kepala' => 'Kepala', 'admin' => 'Admin', 'kasir' => 'Kasir',
    ];

    /** The per-company roles an owner can give; the group roles are flags on the user. */
    public const COMPANY_ROLES = ['kepala', 'admin', 'kasir'];

    public const ABILITIES = [
        'view' => ['kepala', 'admin', 'kasir', 'accountant'],
        'entry' => ['kepala', 'admin'],
        'kasir' => ['kepala', 'admin', 'kasir'],
        'approve' => ['kepala'],
        'period' => ['kepala', 'accountant'],
        'payments' => ['kepala', 'accountant'],
        'masters' => ['kepala'],
        'reports' => ['kepala', 'admin', 'accountant'],
        'lock' => ['accountant'], // tanggal penguncian: Akuntan and Pemilik (user, 2026-11-10)
    ];

    /** Route-name patterns whose ability differs from the default; the first match wins. */
    private const READS = [
        'hauling.reports.*' => 'reports',
        'kantin.profit.*' => 'reports',
        'kantin.kasir.*' => 'kasir',
        'shared.payroll.*' => 'period', // salaries: Kepala, Akuntan, Pemilik
        'shared.payables.*' => 'payments',
        'shared.costs.*' => 'reports', // running costs: not the Kasir
        'workshop.work-orders.create' => 'entry',
        'workshop.work-orders.edit' => 'entry',
        'shared.opnames.create' => 'approve',
        // what goods cost: Kasir sees stock and selling prices only (user, 2026-11-05)
        'shared.items.show' => 'reports',
        'shared.purchases.create' => 'entry',
        'shared.purchases.edit' => 'entry',
        'shared.purchases.*' => 'reports',
    ];

    private const WRITES = [
        'kantin.kasir.*' => 'kasir',
        'hauling.fuel-claims.approve' => 'approve',
        'hauling.fuel-claims.approve-many' => 'approve',
        'hauling.fuel-claims.deduct' => 'approve',
        'hauling.fuel-claims.undecide' => 'approve',
        'hauling.trucks.tank-checks.*' => 'approve', // before hauling.trucks.*: it changes how every later claim reads
        'hauling.trips.cancel' => 'approve',
        'kantin.sales.destroy' => 'approve',
        'shared.opnames.store' => 'approve',
        '*.generate' => 'period',
        'hauling.slips.pay' => 'period',
        'hauling.slips.unpay' => 'period',
        'hauling.settlements.pay' => 'period',
        'hauling.settlements.unpay' => 'period',
        'workshop.commissions.*' => 'period',
        'shared.payroll.*' => 'period',
        'hauling.invoices.pay' => 'payments',
        'hauling.invoices.payments.*' => 'payments',
        'workshop.receivables.*' => 'payments',
        'shared.payables.*' => 'payments',
        'shared.costs.*' => 'payments',
        'kantin.debts.*' => 'payments',
        'hauling.trucks.*' => 'masters',
        'hauling.routes.*' => 'masters',
        'hauling.places.*' => 'masters',
        'hauling.rates.*' => 'masters',
        'hauling.settings.*' => 'masters',
        'workshop.mechanics.*' => 'masters',
        'shared.periods.lock' => 'lock',
        'shared.periods.lock-preview' => 'lock',
        'shared.periods.*' => 'masters',
    ];

    /** Pages of an area exist only for its kind of company (route-name prefix => company codes); elsewhere 404. */
    private const AREAS = [
        'hauling.' => [Company::HAULING],
        'workshop.' => [Company::WORKSHOP],
        'kantin.' => [Company::KANTIN],
        'shared.items.' => [Company::WORKSHOP, Company::KANTIN],
        'shared.purchases.' => [Company::WORKSHOP, Company::KANTIN],
        'shared.opnames.' => [Company::WORKSHOP, Company::KANTIN],
        'shared.payables.' => [Company::WORKSHOP, Company::KANTIN],
        'shared.costs.' => [Company::WORKSHOP, Company::KANTIN],
    ];

    public static function inArea(Company $company, string $routeName): bool
    {
        foreach (self::AREAS as $prefix => $codes) {
            if (str_starts_with($routeName, $prefix)) {
                return in_array($company->code, $codes, true);
            }
        }

        return true;
    }

    /** pemilik / akuntan / kepala / admin / kasir, or null when the user has no place in the company. */
    public static function role(User $user, Company $company): ?string
    {
        if ($user->is_owner) {
            return 'owner';
        }
        if ($user->is_accountant) {
            return 'accountant';
        }

        return $user->companies->firstWhere('id', $company->id)?->pivot->role;
    }

    public static function ability(string $routeName, string $method): string
    {
        foreach ($method === 'GET' || $method === 'HEAD' ? self::READS : self::WRITES as $pattern => $ability) {
            if (fnmatch($pattern, $routeName)) {
                return $ability;
            }
        }

        return $method === 'GET' || $method === 'HEAD' ? 'view' : 'entry';
    }

    public static function allows(User $user, Company $company, string $ability): bool
    {
        $role = self::role($user, $company);

        return $role === 'owner' || in_array($role, self::ABILITIES[$ability] ?? [], true);
    }

    public static function allowsRoute(User $user, Company $company, string $routeName, string $method = 'GET'): bool
    {
        return self::allows($user, $company, self::ability($routeName, $method));
    }

    /** The abilities the user has in the company, for the front end to hide what they can't use. */
    public static function abilities(User $user, Company $company): array
    {
        return array_values(array_filter(array_keys(self::ABILITIES), fn ($a) => self::allows($user, $company, $a)));
    }
}
