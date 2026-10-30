<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Buying per pack (user, 2026-10-30; spec §12: "buy per pack, sell per piece"). An item may name a purchase unit and how
 * many base units it holds; stock, selling and HPP stay in the base unit. A purchase line keeps the pack size it was
 * bought at (1 = per base unit), so a later master change never rewrites a posted purchase.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('items', function (Blueprint $t) {
            $t->string('pack_unit')->nullable()->after('unit');
            $t->decimal('pack_size', 15, 4)->nullable()->after('pack_unit');
        });
        Schema::table('purchase_lines', function (Blueprint $t) {
            $t->decimal('pack_size', 15, 4)->default(1)->after('qty');
        });
    }

    public function down(): void
    {
        Schema::table('purchase_lines', fn (Blueprint $t) => $t->dropColumn('pack_size'));
        Schema::table('items', fn (Blueprint $t) => $t->dropColumn(['pack_unit', 'pack_size']));
    }
};
