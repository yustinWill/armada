<?php

// Hauling pages, inside the /{company} group of routes/web.php (company bound and queries scoped by UseCompany).

use App\Http\Controllers\Hauling\ExpenseController;
use App\Http\Controllers\Hauling\FuelClaimController;
use App\Http\Controllers\Hauling\InvoiceController;
use App\Http\Controllers\Hauling\SettlementController;
use App\Http\Controllers\Hauling\SlipController;
use App\Http\Controllers\Hauling\TripController;
use Illuminate\Support\Facades\Route;

Route::prefix('surat-tugas')->name('hauling.trips.')->controller(TripController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::post('/', 'store')->name('store');
    Route::put('/{trip}', 'update')->name('update');
    Route::put('/{trip}/timbangan', 'weigh')->name('weigh');
    Route::post('/{trip}/batal', 'cancel')->name('cancel');
    Route::get('/{trip}/cetak', 'print')->name('print');
});

Route::prefix('klaim-solar')->name('hauling.fuel-claims.')->controller(FuelClaimController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::get('/ritase', 'trips')->name('trips');
    Route::post('/', 'store')->name('store');
    Route::put('/{claim}', 'update')->name('update');
    Route::post('/{claim}/setujui', 'approve')->name('approve');
    Route::post('/{claim}/potong', 'deduct')->name('deduct');
});

Route::prefix('biaya')->name('hauling.expenses.')->controller(ExpenseController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::post('/', 'store')->name('store');
    Route::put('/{expense}', 'update')->name('update');
    Route::delete('/{expense}', 'destroy')->name('destroy');
});

Route::prefix('slip-sopir')->name('hauling.slips.')->controller(SlipController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::post('/buat', 'generate')->name('generate');
    Route::get('/{slip}', 'show')->name('show');
    Route::post('/{slip}/bayar', 'pay')->name('pay');
});

Route::prefix('settlement-mitra')->name('hauling.settlements.')->controller(SettlementController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::post('/buat', 'generate')->name('generate');
    Route::get('/{settlement}', 'show')->name('show');
    Route::post('/{settlement}/bayar', 'pay')->name('pay');
});

Route::prefix('tagihan')->name('hauling.invoices.')->controller(InvoiceController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::post('/buat', 'generate')->name('generate');
    Route::get('/{invoice}', 'show')->name('show');
    Route::post('/{invoice}/bayar', 'pay')->name('pay');
    Route::delete('/{invoice}/bayar/{payment}', 'destroyPayment')->name('payments.destroy');
});
