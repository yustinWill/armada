<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Leasing and DP are monthly figures; a half-month period charges half (user, 2026-11-24: periods are 1–14 and 15–end). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('trucks', function (Blueprint $table) {
            $table->renameColumn('leasing_per_period', 'leasing_per_month');
            $table->renameColumn('dp_per_period', 'dp_per_month');
        });
    }

    public function down(): void
    {
        Schema::table('trucks', function (Blueprint $table) {
            $table->renameColumn('leasing_per_month', 'leasing_per_period');
            $table->renameColumn('dp_per_month', 'dp_per_period');
        });
    }
};
