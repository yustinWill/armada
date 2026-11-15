<?php

use App\Models\Company;
use App\Models\Period;
use App\Services\Hauling\Leasing;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * What each truck's leasing cost in a closed period (user, 2026-11-15: sisa leasing counts down when the period closes).
 * Periods already locked are recorded at what the reports show now, without lowering sisa leasing: the sisa entered on
 * the truck is taken as today's.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('hauling_leasing_charges')) {
            Schema::create('hauling_leasing_charges', function (Blueprint $t) {
                $t->id();
                $t->foreignId('company_id')->constrained();
                $t->foreignId('period_id')->constrained();
                $t->foreignId('truck_id')->constrained('trucks');
                $t->decimal('amount', 15, 2);
                $t->timestamps();
                $t->unique(['period_id', 'truck_id']);
            });
        }
        Company::whereNotNull('locked_until')->get()->each(fn (Company $c) => Leasing::close($c, countDown: false));
    }

    public function down(): void
    {
        Schema::dropIfExists('hauling_leasing_charges');
        Period::withoutGlobalScopes()->update(['closed_at' => null]);
    }
};
