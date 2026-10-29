<?php

namespace App\Http\Middleware;

use App\Models\Company;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\URL;

/**
 * The {company} in the URL (HL, WS, KT): 404 unless the user may open it; then every query is scoped to it.
 * Runs before route-model binding (bootstrap/app.php), so {trip} etc. are already looked up within the company.
 */
class UseCompany
{
    public function handle(Request $request, Closure $next)
    {
        $company = $request->route('company');
        $company = $company instanceof Company ? $company : Company::where('code', $company)->first();
        abort_unless($company && $request->user()?->canAccessTenant($company), 404);
        $request->route()->setParameter('company', $company);

        app()->instance(Company::CURRENT, $company);
        URL::defaults(['company' => $company->code]); // route('x') needs no company argument

        return $next($request);
    }
}
