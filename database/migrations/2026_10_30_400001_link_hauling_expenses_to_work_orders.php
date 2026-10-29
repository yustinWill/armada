<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** A workshop job on a hauling truck becomes that truck's "Tagihan bengkel" expense; this links the two. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('hauling_expenses', function (Blueprint $t) {
            $t->foreignId('work_order_id')->nullable()->unique()->constrained('workshop_work_orders')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('hauling_expenses', function (Blueprint $t) {
            $t->dropConstrainedForeignId('work_order_id');
        });
    }
};
