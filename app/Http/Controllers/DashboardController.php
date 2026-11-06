<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Support\Access;

/** Dasbor of the company in the URL: each lives in its area's DashboardController. */
class DashboardController extends Controller
{
    public function __invoke(Company $company)
    {
        if ($company->code === Company::WORKSHOP) {
            return app(Workshop\DashboardController::class)(request(), $company);
        }
        if ($company->code === Company::KANTIN) {
            if (! Access::allows(request()->user(), $company, 'reports')) { // the Dasbor is sales and margin; Kasir opens on the till
                return to_route('kantin.kasir.index', ['company' => $company->code]);
            }

            return app(Kantin\DashboardController::class)(request(), $company);
        }
        abort_unless($company->code === Company::HAULING, 404);

        return app(Hauling\DashboardController::class)(request(), $company);
    }
}
