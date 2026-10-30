<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Fixed roles (App\Support\Access): a role per user per company, and the group-level accountant beside the owner. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('company_user', fn (Blueprint $t) => $t->string('role')->default('admin')); // kepala | admin | kasir
        Schema::table('users', fn (Blueprint $t) => $t->boolean('is_accountant')->default(false));
    }

    public function down(): void
    {
        Schema::table('company_user', fn (Blueprint $t) => $t->dropColumn('role'));
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('is_accountant'));
    }
};
