<?php

namespace App\Http\Middleware;

use App\Models\Company;
use App\Support\Access;
use Closure;
use Illuminate\Http\Request;

/** Checks every company page and action against App\Support\Access (its area, then the role); runs after UseCompany. */
class AuthorizeRoute
{
    public function handle(Request $request, Closure $next)
    {
        abort_unless(Access::inArea(app(Company::CURRENT), (string) $request->route()->getName()), 404); // e.g. /KT/surat-tugas
        abort_unless(Access::allowsRoute($request->user(), app(Company::CURRENT), (string) $request->route()->getName(), $request->method()), 403,
            'Peran Anda tidak boleh melakukan ini.');

        return $next($request);
    }
}
