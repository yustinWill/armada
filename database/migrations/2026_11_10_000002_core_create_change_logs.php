<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Riwayat perubahan (user, 2026-11-10): who added, changed or deleted what, written by App\Models\ChangeLog. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('change_logs', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->nullable()->constrained();
            $t->foreignId('user_id')->constrained();
            $t->string('action', 10); // created | updated | deleted
            $t->string('subject_type', 100);
            $t->unsignedBigInteger('subject_id');
            $t->string('label')->nullable();
            $t->json('changes'); // updated: {field: [before, after]}; created / deleted: the row
            $t->timestamp('created_at')->useCurrent();
            $t->index(['subject_type', 'subject_id']);
            $t->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('change_logs');
    }
};
