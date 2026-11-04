<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** One row that Numbers::next locks until the saver commits. Nothing references it, so a foreign key can't deadlock on it. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('number_lock', function (Blueprint $t) {
            $t->id();
        });
        DB::table('number_lock')->insert(['id' => 1]);
    }

    public function down(): void
    {
        Schema::dropIfExists('number_lock');
    }
};
