<?php

// Hauling pages, inside the /{company} group of routes/web.php (company bound and queries scoped by UseCompany).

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
