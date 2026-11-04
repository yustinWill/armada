<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Hutang (user, 2026-11-04): payments on credit purchases. `source` = 'lark' marks an opening balance from Lark
 * (golive:import-lark-opening): no lines, no stock, and its total is what was still owed; it stays out of sales figures.
 */
return new class extends Migration
{
    private const OPENING = ['purchases', 'workshop_work_orders', 'kantin_sales'];

    public function up(): void
    {
        Schema::create('purchase_payments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('purchase_id')->constrained()->cascadeOnDelete();
            $t->date('date');
            $t->decimal('amount', 15, 2);
            $t->string('note')->nullable();
            $t->timestamps();
        });

        foreach (self::OPENING as $table) {
            Schema::table($table, fn (Blueprint $t) => $t->string('source', 20)->nullable());
        }
    }

    public function down(): void
    {
        foreach (self::OPENING as $table) {
            Schema::table($table, fn (Blueprint $t) => $t->dropColumn('source'));
        }
        Schema::dropIfExists('purchase_payments');
    }
};
