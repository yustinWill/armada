<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// The Bengkel(s) a mechanic works in (user, 2026-12-19): mechanics are shared contacts, so without this every Bengkel listed
// every mechanic. Today's mechanics all work at the Bengkel(s) that exist now.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workshop_mechanics', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained()->cascadeOnDelete();
            $t->foreignId('contact_id')->constrained()->cascadeOnDelete();
            $t->unique(['company_id', 'contact_id']);
        });

        $bengkels = DB::table('companies')->where('kind', 'WS')->pluck('id');
        foreach (DB::table('contacts')->where('is_mechanic', true)->pluck('id') as $mechanic) {
            foreach ($bengkels as $company) {
                DB::table('workshop_mechanics')->insert(['company_id' => $company, 'contact_id' => $mechanic]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('workshop_mechanics');
    }
};
