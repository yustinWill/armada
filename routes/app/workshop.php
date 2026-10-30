<?php

// Bengkel WSTA pages, inside the /{company} group of routes/web.php; only under /WS (another company's URL is a 404).

use App\Http\Controllers\Workshop\CommissionController;
use App\Http\Controllers\Workshop\MechanicBoardController;
use App\Http\Controllers\Workshop\MechanicController;
use App\Http\Controllers\Workshop\OpnameController;
use App\Http\Controllers\Workshop\ReceivableController;
use App\Http\Controllers\Workshop\VehicleController;
use App\Http\Controllers\Workshop\WorkOrderController;
use App\Models\Company;
use Illuminate\Support\Facades\Route;

Route::where(['company' => Company::WORKSHOP])->name('workshop.')->group(function () {
    Route::prefix('work-order')->name('work-orders.')->controller(WorkOrderController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::get('/baru', 'create')->name('create');
        Route::post('/', 'store')->name('store');
        Route::get('/{workOrder}', 'show')->name('show');
        Route::get('/{workOrder}/ubah', 'edit')->name('edit');
        Route::put('/{workOrder}', 'update')->name('update');
        Route::post('/{workOrder}/selesai', 'finish')->name('finish');
    });

    Route::prefix('papan-mekanik')->name('board.')->controller(MechanicBoardController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/tugaskan', 'assign')->name('assign');
    });

    Route::prefix('komisi')->name('commissions.')->controller(CommissionController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/posting', 'post')->name('post');
        Route::post('/{commission}/bayar', 'pay')->name('pay');
    });

    Route::prefix('piutang')->name('receivables.')->controller(ReceivableController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/{workOrder}/bayar', 'receive')->name('receive');
    });

    Route::prefix('stok-opname')->name('opnames.')->controller(OpnameController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::get('/baru', 'create')->name('create');
        Route::post('/', 'store')->name('store');
        Route::get('/{opname}', 'show')->name('show');
    });

    Route::prefix('kendaraan')->name('vehicles.')->controller(VehicleController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/', 'store')->name('store');
        Route::put('/{vehicle}', 'update')->name('update');
    });

    Route::prefix('mekanik')->name('mechanics.')->controller(MechanicController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/', 'store')->name('store');
        Route::put('/{mechanic}', 'update')->name('update');
    });
});
