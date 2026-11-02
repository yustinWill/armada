<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// fuel the truck's tank holds: the most a fill can leave in it, so an estimated level above it is fuel used beyond standard
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('trucks', function (Blueprint $t) {
            $t->decimal('tank_liters', 8, 2)->nullable()->after('model');
        });
    }

    public function down(): void
    {
        Schema::table('trucks', function (Blueprint $t) {
            $t->dropColumn('tank_liters');
        });
    }
};
