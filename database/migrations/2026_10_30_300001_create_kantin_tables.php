<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Kantin sales from the cashier, and the sheet's daily totals for days before the cashier existed. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('kantin_sales', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number');
            $t->date('date');
            $t->foreignId('contact_id')->nullable()->constrained(); // null = umum (walk-in, cash only)
            $t->string('payment')->default('cash'); // cash | credit | potong
            $t->decimal('total', 15, 2)->default(0);
            $t->decimal('hpp', 15, 2)->default(0);
            $t->timestamp('paid_at')->nullable(); // a credit sale paid in cash later
            $t->string('note')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'number']);
            $t->index(['company_id', 'date']);
        });

        Schema::create('kantin_sale_lines', function (Blueprint $t) {
            $t->id();
            $t->foreignId('sale_id')->constrained('kantin_sales')->cascadeOnDelete();
            $t->foreignId('item_id')->constrained();
            $t->decimal('qty', 15, 2);
            $t->decimal('price', 15, 2);
            $t->decimal('amount', 15, 2);
            $t->decimal('cost', 15, 2)->default(0); // moving-average HPP per unit at the sale date
            $t->decimal('hpp', 15, 2)->default(0);
        });

        // Added to the cashier's sales of the same day, so a day the sheet only summed still shows in Laba Rugi.
        Schema::create('kantin_day_totals', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->date('date');
            $t->unsignedInteger('sales_count');
            $t->decimal('amount', 15, 2);
            $t->decimal('hpp', 15, 2);
            $t->string('note')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'date']);
        });
    }

    public function down(): void
    {
        foreach (['kantin_day_totals', 'kantin_sale_lines', 'kantin_sales'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
