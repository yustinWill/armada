<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Simple staff payroll (spec §4, as the Lark sheet): per company, who is on staff with their base pay; per period, a pay
 * slip of base + overtime + bonus − deductions. No PPh21/BPJS.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employees', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->foreignId('contact_id')->constrained();
            $t->decimal('base_pay', 15, 2)->default(0); // per period
            $t->string('position')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'contact_id']);
        });

        Schema::create('pay_slips', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->foreignId('period_id')->constrained();
            $t->foreignId('contact_id')->constrained();
            $t->string('number'); // GJ-2610-0001
            $t->decimal('base_pay', 15, 2);
            $t->decimal('overtime', 15, 2)->default(0);
            $t->decimal('bonus', 15, 2)->default(0);
            $t->decimal('deductions', 15, 2)->default(0);
            $t->decimal('net', 15, 2);
            $t->timestamp('paid_at')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'number']);
            $t->unique(['period_id', 'contact_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pay_slips');
        Schema::dropIfExists('employees');
    }
};
