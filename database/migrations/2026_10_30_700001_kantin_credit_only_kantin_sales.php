<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The kantin records only cash and kredit (user, 2026-10-30): potong gaji is decided at the pay run. A potong sale
 * becomes kredit; one already netted by a slip keeps its settled Deduction row and is paid as of that date, an open
 * one loses its Deduction row and waits as kredit. The Kepala-approval columns of 600001 go.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (DB::table('kantin_sales')->where('payment', 'potong')->pluck('id') as $id) {
            $settled = DB::table('deductions')->where('source', 'kantin_sale')->where('source_id', $id)->value('settled_at');
            DB::table('deductions')->where('source', 'kantin_sale')->where('source_id', $id)->whereNull('settled_at')->delete();
            DB::table('kantin_sales')->where('id', $id)->update(['payment' => 'credit', 'paid_at' => $settled]);
        }

        Schema::table('kantin_sales', function (Blueprint $t) {
            $t->dropConstrainedForeignId('potong_by');
            $t->dropColumn('potong_at');
        });
    }

    public function down(): void
    {
        Schema::table('kantin_sales', function (Blueprint $t) {
            $t->foreignId('potong_by')->nullable()->after('paid_at')->constrained('users');
            $t->timestamp('potong_at')->nullable()->after('potong_by');
        });
    }
};
