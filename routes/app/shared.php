<?php

// Screens every company shares, inside the /{company} group of routes/web.php. Kontak and Periode are under every company;
// Barang & Stok, Pembelian, Stok Opname, Hutang and Biaya Operasional only under the workshop and the kantin (another company's URL is a 404).

use App\Http\Controllers\Shared\AttachmentController;
use App\Http\Controllers\Shared\ContactController;
use App\Http\Controllers\Shared\ItemController;
use App\Http\Controllers\Shared\OperatingCostController;
use App\Http\Controllers\Shared\PayableController;
use App\Http\Controllers\Shared\PayrollController;
use App\Http\Controllers\Shared\PeriodController;
use App\Http\Controllers\Shared\PurchaseController;
use App\Http\Controllers\Workshop\OpnameController;
use App\Models\Company;
use Illuminate\Support\Facades\Route;

Route::name('shared.')->group(function () {
    Route::get('/lampiran/{attachment}', [AttachmentController::class, 'show'])->name('attachments.show');
    Route::delete('/lampiran/{attachment}', [AttachmentController::class, 'destroy'])->name('attachments.destroy');

    Route::prefix('kontak')->name('contacts.')->controller(ContactController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/', 'store')->name('store');
        Route::put('/{contact}', 'update')->name('update');
        Route::delete('/{contact}', 'destroy')->name('destroy');
    });

    Route::prefix('gaji')->name('payroll.')->controller(PayrollController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/karyawan', 'store')->name('store');
        Route::put('/karyawan/{employee}', 'update')->name('update');
        Route::delete('/karyawan/{employee}', 'destroy')->name('destroy');
        Route::post('/posting', 'post')->name('post');
        Route::post('/{paySlip}/bayar', 'pay')->name('pay');
        Route::post('/{paySlip}/batal-bayar', 'unpay')->name('unpay');
    });

    Route::prefix('periode')->name('periods.')->controller(PeriodController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/', 'store')->name('store');
        Route::put('/kunci', 'lock')->name('lock');
        Route::get('/kunci/pratinjau', 'lockPreview')->name('lock-preview');
        Route::put('/{period}', 'update')->name('update');
    });

    Route::where(['company' => Company::WORKSHOP.'|'.Company::KANTIN])->group(function () {
        Route::prefix('barang')->name('items.')->controller(ItemController::class)->group(function () {
            Route::get('/', 'index')->name('index');
            Route::post('/', 'store')->name('store');
            Route::get('/{item}', 'show')->name('show');
            Route::put('/{item}', 'update')->name('update');
        });

        Route::prefix('stok-opname')->name('opnames.')->controller(OpnameController::class)->group(function () {
            Route::get('/', 'index')->name('index');
            Route::get('/baru', 'create')->name('create');
            Route::post('/', 'store')->name('store');
            Route::get('/{opname}', 'show')->name('show');
        });

        Route::prefix('pembelian')->name('purchases.')->controller(PurchaseController::class)->group(function () {
            Route::get('/', 'index')->name('index');
            Route::get('/baru', 'create')->name('create');
            Route::post('/', 'store')->name('store');
            Route::get('/{purchase}', 'show')->name('show');
            Route::get('/{purchase}/ubah', 'edit')->name('edit');
            Route::put('/{purchase}', 'update')->name('update');
        });

        Route::prefix('hutang')->name('payables.')->controller(PayableController::class)->group(function () {
            Route::get('/', 'index')->name('index');
            Route::post('/{purchase}/bayar', 'pay')->name('pay');
            Route::delete('/{purchase}/bayar/{payment}', 'destroyPayment')->name('payments.destroy');
        });

        Route::prefix('biaya-operasional')->name('costs.')->controller(OperatingCostController::class)->group(function () {
            Route::get('/', 'index')->name('index');
            Route::post('/', 'store')->name('store');
            Route::put('/{operatingCost}', 'update')->name('update');
            Route::delete('/{operatingCost}', 'destroy')->name('destroy');
        });
    });
});
