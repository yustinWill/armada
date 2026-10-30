<?php

use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\DashboardController;
use App\Http\Middleware\UseCompany;
use Filament\Facades\Filament;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('/masuk', [LoginController::class, 'show'])->name('login');
    Route::post('/masuk', [LoginController::class, 'store']);
});

Route::middleware('auth')->group(function () {
    Route::post('/keluar', [LoginController::class, 'destroy'])->name('logout');
    require __DIR__.'/owner.php';
    Route::get('/', fn () => redirect()->route('dashboard', request()->user()->getTenants(Filament::getPanel('app'))->first()->code))->name('home');

    // every page of a company: /{HL|WS|KT}/...; UseCompany checks access and scopes queries to it.
    // Each area keeps its routes in routes/app/<area>.php, so parallel work never edits the same file.
    Route::prefix('{company:code}')->where(['company' => '[A-Z]{2,8}'])->middleware(UseCompany::class)->group(function () {
        Route::get('/', DashboardController::class)->name('dashboard');
        foreach (glob(__DIR__.'/app/*.php') as $file) {
            require $file;
        }
    });
});
