<?php

namespace App\Http\Middleware;

use App\Models\Company;
use App\Support\Access;
use Closure;
use Illuminate\Http\Request;

/** Checks every company page and action against App\Support\Access; runs after UseCompany. */
class AuthorizeRoute
{
    public function handle(Request $request, Closure $next)
    {
        abort_unless(Access::allowsRoute($request->user(), app(Company::CURRENT), (string) $request->route()->getName(), $request->method()), 403,
            'Peran Anda tidak boleh melakukan ini.');

        return $next($request);
    }
}
