<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** A company's kind (HL hauling, WS bengkel, KT kantin), apart from its code, so a kind can have a second company (user, 2026-12-11). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $t) {
            $t->string('kind', 2)->nullable()->after('code');
        });
        DB::table('companies')->whereIn('code', ['HL', 'WS', 'KT'])->update(['kind' => DB::raw('code')]);
    }

    public function down(): void
    {
        Schema::table('companies', fn (Blueprint $t) => $t->dropColumn('kind'));
    }
};
