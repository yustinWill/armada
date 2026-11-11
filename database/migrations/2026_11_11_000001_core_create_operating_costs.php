<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Biaya operasional of Bengkel and Kantin (user, 2026-11-11): running costs that reach Laba Rugi as beban. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('operating_costs', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number');
            $t->date('date');
            $t->string('kind'); // see OperatingCost::KINDS
            $t->decimal('amount', 15, 2);
            $t->string('note')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'number']);
            $t->index(['company_id', 'date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('operating_costs');
    }
};
