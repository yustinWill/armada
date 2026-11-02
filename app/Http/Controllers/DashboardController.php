<?php

namespace App\Http\Controllers;

use App\Models\Company;

/** Dasbor of the company in the URL: each lives in its area's DashboardController. */
class DashboardController extends Controller
{
    public function __invoke(Company $company)
    {
        if ($company->code === Company::WORKSHOP) {
            return app(Workshop\DashboardController::class)(request(), $company);
        }
        if ($company->code === Company::KANTIN) {
            return app(Kantin\DashboardController::class)(request(), $company);
        }
        abort_unless($company->code === Company::HAULING, 404);

        return app(Hauling\DashboardController::class)(request(), $company);
    }
}
