<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// A contact who has left (a mechanic, driver, supplier…) is switched off: gone from pickers and boards, kept on every document.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('contacts', fn (Blueprint $t) => $t->boolean('active')->default(true)->after('name'));
    }

    public function down(): void
    {
        Schema::table('contacts', fn (Blueprint $t) => $t->dropColumn('active'));
    }
};
