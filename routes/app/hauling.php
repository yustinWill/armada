<?php

// Hauling pages, inside the /{company} group of routes/web.php (company bound and queries scoped by UseCompany).

use App\Http\Controllers\Hauling\CustomerController;
use App\Http\Controllers\Hauling\DashboardController;
use App\Http\Controllers\Hauling\DriverController;
use App\Http\Controllers\Hauling\ExpenseController;
use App\Http\Controllers\Hauling\FuelClaimController;
use App\Http\Controllers\Hauling\InvoiceController;
use App\Http\Controllers\Hauling\MasterController;
use App\Http\Controllers\Hauling\ReportController;
use App\Http\Controllers\Hauling\SettlementController;
use App\Http\Controllers\Hauling\SlipController;
use App\Http\Controllers\Hauling\TripController;
use App\Http\Controllers\Hauling\TruckController;
use Illuminate\Support\Facades\Route;

Route::get('/aktivitas', [DashboardController::class, 'activity'])->name('hauling.activity');

Route::prefix('surat-tugas')->name('hauling.trips.')->controller(TripController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::post('/', 'store')->name('store');
    Route::put('/{trip}', 'update')->name('update');
    Route::post('/{trip}/timbangan', 'weigh')->name('weigh'); // Tiba; POST because it carries photos
    Route::post('/{trip}/batal', 'cancel')->name('cancel');
    Route::get('/{trip}', 'show')->name('show');
    Route::get('/{trip}/cetak', 'print')->name('print');
});

Route::prefix('klaim-solar')->name('hauling.fuel-claims.')->controller(FuelClaimController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::get('/ritase', 'trips')->name('trips');
    Route::get('/{claim}', 'show')->name('show');
    Route::post('/', 'store')->name('store');
    Route::post('/setujui', 'approveMany')->name('approve-many');
    Route::put('/{claim}', 'update')->name('update');
    Route::post('/{claim}/setujui', 'approve')->name('approve');
    Route::post('/{claim}/potong', 'deduct')->name('deduct');
    Route::post('/{claim}/batal-keputusan', 'undecide')->name('undecide');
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
    Route::post('/{slip}/batal-bayar', 'unpay')->name('unpay');
});

Route::prefix('settlement-mitra')->name('hauling.settlements.')->controller(SettlementController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::post('/buat', 'generate')->name('generate');
    Route::get('/{settlement}', 'show')->name('show');
    Route::post('/{settlement}/bayar', 'pay')->name('pay');
    Route::post('/{settlement}/batal-bayar', 'unpay')->name('unpay');
});

Route::prefix('tagihan')->name('hauling.invoices.')->controller(InvoiceController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::post('/buat', 'generate')->name('generate');
    Route::get('/{invoice}', 'show')->name('show');
    Route::post('/{invoice}/bayar', 'pay')->name('pay');
    Route::delete('/{invoice}/bayar/{payment}', 'destroyPayment')->name('payments.destroy');
});

Route::get('/laporan/{report}', [ReportController::class, 'show'])->name('hauling.reports.show');
Route::get('/laporan/{report}/csv', [ReportController::class, 'csv'])->name('hauling.reports.csv');

Route::controller(MasterController::class)->name('hauling.')->group(function () {
    Route::get('/truk', 'trucks')->name('trucks.index');
    Route::post('/truk', 'saveTruck')->name('trucks.store');
    Route::put('/truk/{truck}', 'saveTruck')->name('trucks.update');
});
Route::get('/status-truk', [TruckController::class, 'status'])->name('hauling.trucks.status');
Route::get('/truk/{truck}', [TruckController::class, 'show'])->name('hauling.trucks.show');
Route::post('/truk/{truck}/cek-tangki', [TruckController::class, 'storeCheck'])->name('hauling.trucks.tank-checks.store');
Route::delete('/truk/{truck}/cek-tangki/{check}', [TruckController::class, 'destroyCheck'])->name('hauling.trucks.tank-checks.destroy');
Route::controller(MasterController::class)->name('hauling.')->group(function () {
    Route::get('/rute', 'routes')->name('routes.index');
    Route::post('/rute', 'saveRoute')->name('routes.store');
    Route::get('/rute/{route}', 'route')->name('routes.show');
    Route::put('/rute/{route}', 'saveRoute')->name('routes.update');
    Route::get('/rute/kalibrasi/pratinjau', 'calibratePreview')->name('routes.calibrate-preview');
    Route::post('/rute/kalibrasi', 'calibrate')->name('routes.calibrate');
    Route::get('/pit-pelabuhan', 'places')->name('places.index');
    Route::post('/pit-pelabuhan', 'savePlace')->name('places.store');
    Route::get('/pit-pelabuhan/{place}', 'place')->name('places.show');
    Route::put('/pit-pelabuhan/{place}', 'savePlace')->name('places.update');
    Route::post('/tarif', 'saveRate')->name('rates.store');
    Route::put('/tarif/{rate}', 'saveRate')->name('rates.update');
    Route::get('/pengaturan-hauling', 'settings')->name('settings');
    Route::put('/pengaturan-hauling', 'saveSettings')->name('settings.update');
});

// Pelanggan (user, 2026-11-13): each customer with its tarif, invoices, trips and history; the tarif is saved through hauling.rates.*
Route::get('/pelanggan', [CustomerController::class, 'index'])->name('hauling.customers.index');
Route::get('/pelanggan/{contact}', [CustomerController::class, 'show'])->name('hauling.customers.show');

// a driver's period: trips, days worked, fuel claims, slips and what they owe (user, 2026-11-13)
Route::get('/sopir/{contact}', [DriverController::class, 'show'])->name('hauling.drivers.show');
