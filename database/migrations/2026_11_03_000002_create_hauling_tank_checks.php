<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// a reading of the fuel actually in a truck's tank: the estimate continues from it (user, 2026-11-03)
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('hauling_tank_checks', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->foreignId('truck_id')->constrained();
            $t->date('date');
            $t->decimal('liters', 8, 2); // in the tank at the end of that day
            $t->string('note');
            $t->foreignId('created_by')->constrained('users');
            $t->foreignId('deleted_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->softDeletes(); // a check removed by mistake stays on record, with who removed it
            $t->index(['truck_id', 'date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('hauling_tank_checks');
    }
};
