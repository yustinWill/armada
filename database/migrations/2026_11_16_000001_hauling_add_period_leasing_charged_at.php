<?php

use App\Models\Company;
use App\Services\Hauling\Leasing;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * When a period's leasing was charged (App\Services\Hauling\Leasing). Its own column: periods.closed_at was already set
 * by the sample close (HaulingCloseSeeder), so reusing it read Sep-P2 as charged with nothing recorded (leasing Rp 0).
 * Periods already locked are recorded at what the reports show, without lowering sisa leasing: the sisa entered on the
 * truck is taken as today's. (No company had a lock on staging when this shipped.)
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('periods', 'leasing_charged_at')) {
            Schema::table('periods', fn (Blueprint $t) => $t->timestamp('leasing_charged_at')->nullable()->after('closed_at'));
        }
        Company::whereNotNull('locked_until')->get()->each(fn (Company $c) => Leasing::close($c, countDown: false));
    }

    public function down(): void
    {
        Schema::table('periods', fn (Blueprint $t) => $t->dropColumn('leasing_charged_at'));
    }
};
