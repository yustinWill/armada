<?php

// Kantin pages, inside the /{company} group of routes/web.php (company bound and queries scoped by UseCompany).

use App\Http\Controllers\Kantin\DebtController;
use App\Http\Controllers\Kantin\KasirController;
use App\Http\Controllers\Kantin\ProfitController;
use App\Http\Controllers\Kantin\SaleController;
use Illuminate\Support\Facades\Route;

// only for kantin companies (Access::AREAS): elsewhere a 404
Route::group([], function () {
    Route::prefix('kasir')->name('kantin.kasir.')->controller(KasirController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/', 'store')->name('store');
        Route::post('/pembeli', 'buyer')->name('buyer');
    });

    Route::prefix('penjualan')->name('kantin.sales.')->controller(SaleController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::get('/{sale}', 'show')->name('show');
        Route::delete('/{sale}', 'destroy')->name('destroy');
    });

    Route::get('/siapa-berutang', [DebtController::class, 'index'])->name('kantin.debts.index');
    Route::post('/siapa-berutang/{contact}/lunas', [DebtController::class, 'pay'])->name('kantin.debts.pay');
    Route::post('/siapa-berutang/{contact}/batal-lunas', [DebtController::class, 'unpay'])->name('kantin.debts.unpay');
    Route::get('/laba-rugi', [ProfitController::class, 'index'])->name('kantin.profit.index');
});
