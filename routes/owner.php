<?php

use App\Http\Controllers\Owner\OwnerController;
use Illuminate\Support\Facades\Route;

// The owner's all-companies pages: no {company} in the URL, so nothing is scoped; OwnerController lets the owner and the accountant in.
Route::prefix('pemilik')->name('owner.')->controller(OwnerController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::get('truk', 'trucks')->name('trucks');
    Route::get('sopir', 'drivers')->name('drivers');
    Route::get('rute', 'routes')->name('routes');
    Route::get('bengkel', 'workshop')->name('workshop');
    Route::get('kantin', 'kantin')->name('kantin');
    Route::get('piutang', 'receivables')->name('receivables');
    Route::get('potongan', 'deductions')->name('deductions');
    Route::get('laba-rugi', 'profit')->name('profit');
    Route::get('riwayat', 'history')->name('history');
});
