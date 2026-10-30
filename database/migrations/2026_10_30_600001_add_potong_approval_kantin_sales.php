<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Who put a sale on potong gaji, and when (user, 2026-10-30: only a Kepala may; a Kasir rings Kredit).
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('kantin_sales', function (Blueprint $t) {
            $t->foreignId('potong_by')->nullable()->after('paid_at')->constrained('users');
            $t->timestamp('potong_at')->nullable()->after('potong_by');
        });
    }

    public function down(): void
    {
        Schema::table('kantin_sales', function (Blueprint $t) {
            $t->dropConstrainedForeignId('potong_by');
            $t->dropColumn('potong_at');
        });
    }
};
