<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// A part's default service (user, 2026-10-30): adding the part to a work order also adds this service line at its fee.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('items', function (Blueprint $t) {
            $t->foreignId('service_item_id')->nullable()->after('min_stock')->constrained('items')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('items', function (Blueprint $t) {
            $t->dropConstrainedForeignId('service_item_id');
        });
    }
};
