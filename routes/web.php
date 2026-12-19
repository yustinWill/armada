<?php

use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\CompanyController;
use App\Http\Controllers\UserController;
use App\Http\Middleware\AuthorizeRoute;
use App\Http\Middleware\UseCompany;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('/masuk', [LoginController::class, 'show'])->name('login');
    Route::post('/masuk', [LoginController::class, 'store']);
});

Route::middleware('auth')->group(function () {
    Route::post('/keluar', [LoginController::class, 'destroy'])->name('logout');
    Route::post('/masuk-sebagai/{user}', [LoginController::class, 'switch'])->name('login.switch');
    Route::put('/kata-sandi', [LoginController::class, 'password'])->name('password.update');
    Route::get('/pengguna', [UserController::class, 'index'])->name('users.index');
    Route::post('/pengguna', [UserController::class, 'save'])->name('users.store');
    Route::put('/pengguna/{user}', [UserController::class, 'save'])->name('users.update');
    Route::get('/perusahaan', [CompanyController::class, 'index'])->name('companies.index');
    Route::post('/perusahaan', [CompanyController::class, 'store'])->name('companies.store');
    Route::put('/perusahaan/{company}', [CompanyController::class, 'update'])->whereNumber('company')->name('companies.update');
    require __DIR__.'/owner.php';
    Route::get('/', fn () => redirect()->route('dashboard', request()->user()->accessibleCompanies()->first()->code))->name('home');

    // every page of a company: /{HL|WS|KT}/...; UseCompany checks access and scopes queries to it,
    // AuthorizeRoute checks the user's role may use this page or action (App\Support\Access).
    // Each area keeps its routes in routes/app/<area>.php, so parallel work never edits the same file.
    Route::prefix('{company:code}')->where(['company' => '[A-Z0-9]{2,8}'])->middleware([UseCompany::class, AuthorizeRoute::class])->group(function () {
        Route::get('/', DashboardController::class)->name('dashboard');
        foreach (glob(__DIR__.'/app/*.php') as $file) {
            require $file;
        }
    });
});
