<?php

namespace App\Http\Middleware;

use App\Models\Company;
use App\Models\User;
use App\Services\PeriodClose;
use App\Support\Access;
use App\Support\BusinessTime;
use App\Support\Navigation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $company = app()->bound(Company::CURRENT) ? app(Company::CURRENT) : null;

        return [
            ...parent::share($request),
            'auth' => ['user' => $user?->only('id', 'name', 'email', 'is_owner')],
            // when this page's data was read, for "Data diambil …" under a Dasbor (user, 2026-11-03)
            'fetchedAt' => BusinessTime::iso(now()),
            'businessZone' => now(BusinessTime::zone())->format('T'), // e.g. WITA: the zone business days are counted in
            'businessTz' => BusinessTime::zone(), // the same zone by name, for the browser's "today" (lib/format.ts)
            'companies' => $user ? $user->accessibleCompanies()->map(fn (Company $c) => $c->only('code', 'name', 'short')
                + ['kind' => Company::KINDS[$c->kind] ?? $c->short, 'role' => Access::ROLES[Access::role($user, $c) ?? 'admin']])->values() : [],
            'company' => $company?->only('code', 'name', 'short', 'kind'),
            'role' => $user && $company ? Access::ROLES[Access::role($user, $company) ?? 'admin'] : ($user?->is_owner ? 'Pemilik' : ($user?->is_accountant ? 'Akuntan' : null)),
            'can' => $user && $company ? Access::abilities($user, $company) : [],
            'nav' => $company ? Navigation::for($company, $user) : [],
            // the overdue-close reminder: on the Periode page only (user, 2026-11-26: off the Dasbor, it clutters a demo), for who makes or locks period documents
            'overdueClose' => fn () => $user && $company && $request->routeIs('shared.periods.index') && Access::allows($user, $company, 'period')
                ? PeriodClose::overdue($company) : null,
            // "Semua": the owner dashboards, once they exist (routes/owner.php)
            'groupUrl' => $user && ($user->is_owner || $user->is_accountant) && collect(Route::getRoutes())->contains(fn ($r) => $r->uri() === 'pemilik') ? url('/pemilik') : null,
            'canManageUsers' => (bool) $user?->is_owner,
            // the user toggle while sign-in is off (config/app.php dev_login)
            'devUsers' => $user && config('app.dev_login') ? User::with('companies')->where('is_active', true)->orderBy('id')->get()->map(fn (User $u) => [
                'id' => $u->id, 'name' => $u->name,
                'role' => $u->is_owner ? 'Pemilik' : ($u->is_accountant ? 'Akuntan' : $u->companies->map(fn ($c) => Access::ROLES[$c->pivot->role].' '.$c->short)->join(', ')),
            ]) : null,
            'flash' => ['success' => $request->session()->get('success'), 'error' => $request->session()->get('error')],
        ];
    }
}
