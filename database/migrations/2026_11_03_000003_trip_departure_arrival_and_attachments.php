<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// a surat tugas in two steps (user, 2026-11-03): Berangkat by the pit admin, Tiba by the port admin with the port fuel;
// optional photos/PDFs on both sides
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('hauling_trips', function (Blueprint $t) {
            $t->foreignId('departed_by')->nullable()->after('status')->constrained('users');
            $t->foreignId('arrived_by')->nullable()->after('departed_by')->constrained('users');
            $t->dateTime('arrived_at')->nullable()->after('arrived_by');
            $t->decimal('port_liters', 10, 2)->nullable()->after('destination_kg'); // filled at the port on arrival
            $t->decimal('port_fuel_amount', 15, 2)->nullable()->after('port_liters'); // Rp on the port's receipt
        });
        Schema::create('attachments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->morphs('attachable');
            $t->string('side')->nullable(); // e.g. berangkat | tiba
            $t->string('path');
            $t->string('name');
            $t->string('mime');
            $t->unsignedInteger('size');
            $t->foreignId('uploaded_by')->constrained('users');
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attachments');
        Schema::table('hauling_trips', function (Blueprint $t) {
            $t->dropConstrainedForeignId('departed_by');
            $t->dropConstrainedForeignId('arrived_by');
            $t->dropColumn(['arrived_at', 'port_liters', 'port_fuel_amount']);
        });
    }
};
