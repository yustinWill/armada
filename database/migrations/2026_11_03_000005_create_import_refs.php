<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Go-live imports (user, 2026-11-03): every row an import writes remembers the source record it came from, so a
 * re-run skips what is already in and any armada row can be traced back to its Lark row. Trips settled in Lark
 * carry `source`, which keeps them out of driver slips, customer invoices and the fuel-claim pickers.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('import_refs', function (Blueprint $t) {
            $t->id();
            $t->string('source');      // lark
            $t->string('base');        // the Lark base token (one base = one half-month period)
            $t->string('table');       // the Lark table, e.g. "Perhitungan Houling (Harian)"
            $t->string('record_id');   // the Lark record id
            $t->morphs('model');       // the armada row it became
            $t->timestamp('created_at')->nullable();
            $t->unique(['source', 'base', 'table', 'record_id', 'model_type']);
        });

        Schema::table('hauling_trips', function (Blueprint $t) {
            $t->string('source')->nullable()->after('status'); // null = made in armada; 'lark' = history, paid and settled in Lark
        });
    }

    public function down(): void
    {
        Schema::table('hauling_trips', fn (Blueprint $t) => $t->dropColumn('source'));
        Schema::dropIfExists('import_refs');
    }
};
