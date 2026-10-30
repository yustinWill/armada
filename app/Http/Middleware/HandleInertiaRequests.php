<?php

namespace App\Http\Middleware;

use App\Models\Company;
use App\Support\Navigation;
use Filament\Facades\Filament;
use Illuminate\Http\Request;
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
            'companies' => $user ? $user->getTenants(Filament::getPanel('app'))->map->only('code', 'name', 'short')->values() : [],
            'company' => $company?->only('code', 'name', 'short'),
            'nav' => $company ? Navigation::for($company) : [],
            'flash' => ['success' => $request->session()->get('success'), 'error' => $request->session()->get('error')],
        ];
    }
}
