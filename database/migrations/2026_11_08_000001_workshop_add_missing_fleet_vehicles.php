<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Trucks added in Hauling before Truck::booted made them Bengkel vehicles get theirs now; existing vehicles are left alone. */
return new class extends Migration
{
    public function up(): void
    {
        $hl = DB::table('companies')->where('code', 'HL')->value('id');
        $ws = DB::table('companies')->where('code', 'WS')->value('id');
        if (! $hl || ! $ws) {
            return;
        }
        $have = DB::table('workshop_vehicles')->where('company_id', $ws)->pluck('code')->all();
        foreach (DB::table('trucks')->where('company_id', $hl)->whereNotIn('code', $have)->get(['code', 'partner_id']) as $t) {
            DB::table('workshop_vehicles')->insert(['company_id' => $ws, 'code' => $t->code, 'type' => 'internal', 'contact_id' => $t->partner_id, 'created_at' => now(), 'updated_at' => now()]);
        }
    }
};
