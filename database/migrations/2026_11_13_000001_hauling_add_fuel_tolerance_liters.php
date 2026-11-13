<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Fuel tolerance in litres per ritase next to the percent; a claim is over only above the larger of the two (0 = off). */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('hauling_settings', 'fuel_tolerance_liters')) {
            Schema::table('hauling_settings', fn (Blueprint $t) => $t->decimal('fuel_tolerance_liters', 6, 2)->default(0)->after('fuel_tolerance_pct'));
        }
    }

    public function down(): void
    {
        Schema::table('hauling_settings', fn (Blueprint $t) => $t->dropColumn('fuel_tolerance_liters'));
    }
};
