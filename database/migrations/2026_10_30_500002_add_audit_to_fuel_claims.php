<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Who entered a fuel claim, and who decided it and when: the claim's timeline. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('hauling_fuel_claims', function (Blueprint $t) {
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamp('decided_at')->nullable();
            $t->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('hauling_fuel_claims', function (Blueprint $t) {
            $t->dropConstrainedForeignId('created_by');
            $t->dropColumn('decided_at');
            $t->dropConstrainedForeignId('decided_by');
        });
    }
};
