<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Bengkel WSTA: vehicles, work orders, mechanics' work, receipts, commission and stock opname. */
return new class extends Migration
{
    public function up(): void
    {
        // Internal = a hauling truck (billed to HL; a partner truck's owner pays potong). Eksternal/Franchise = outside customer.
        Schema::create('workshop_vehicles', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('code'); // the plate, "HRN 12"
            $t->string('type')->default('external'); // internal | external | franchise
            $t->foreignId('contact_id')->nullable()->constrained(); // owner: partner or customer; null = Armada Hauling's own truck
            $t->string('note')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'code']);
        });

        Schema::create('workshop_work_orders', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number');
            $t->foreignId('vehicle_id')->constrained('workshop_vehicles');
            $t->foreignId('contact_id')->nullable()->constrained(); // billed to; null = Armada Hauling (intercompany)
            $t->foreignId('driver_id')->nullable()->constrained('contacts');
            $t->dateTime('in_at');
            $t->dateTime('out_at')->nullable(); // null = still in the workshop
            $t->date('date')->nullable(); // the invoice date = the out date; stock leaves on it
            $t->string('complaint')->nullable();
            $t->string('payment')->default('credit'); // cash | credit | potong
            $t->date('due_on')->nullable();
            $t->decimal('parts_total', 15, 2)->default(0);
            $t->decimal('service_total', 15, 2)->default(0);
            $t->decimal('total', 15, 2)->default(0);
            $t->decimal('cost', 15, 2)->default(0); // HPP of the parts
            $t->timestamps();
            $t->unique(['company_id', 'number']);
            $t->index(['company_id', 'date']);
        });

        // Mechanics assigned to the job (the board); the service lines name who did each service.
        Schema::create('workshop_work_order_mechanics', function (Blueprint $t) {
            $t->foreignId('work_order_id')->constrained('workshop_work_orders')->cascadeOnDelete();
            $t->foreignId('contact_id')->constrained();
            $t->primary(['work_order_id', 'contact_id']);
        });

        Schema::create('workshop_work_order_lines', function (Blueprint $t) {
            $t->id();
            $t->foreignId('work_order_id')->constrained('workshop_work_orders')->cascadeOnDelete();
            $t->foreignId('item_id')->constrained();
            $t->decimal('qty', 15, 2);
            $t->decimal('price', 15, 2);
            $t->decimal('amount', 15, 2);
            $t->decimal('unit_cost', 15, 2)->nullable(); // HPP at posting, parts only
        });

        Schema::create('workshop_line_mechanics', function (Blueprint $t) {
            $t->id(); // a row of the mechanic's work log
            $t->foreignId('line_id')->constrained('workshop_work_order_lines')->cascadeOnDelete();
            $t->foreignId('contact_id')->constrained();
            $t->decimal('share', 7, 6)->default(1); // the mechanic's part of the line, even by default
            $t->unique(['line_id', 'contact_id']);
        });

        // Instalments received on a credit work order.
        Schema::create('workshop_receipts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('work_order_id')->constrained('workshop_work_orders')->cascadeOnDelete();
            $t->date('date');
            $t->decimal('amount', 15, 2);
            $t->string('note')->nullable();
            $t->timestamps();
        });

        // Work done before the system (from the Lark recap), counted into that period's commission and occupancy.
        Schema::create('workshop_mechanic_recaps', function (Blueprint $t) {
            $t->id();
            $t->foreignId('period_id')->constrained();
            $t->foreignId('contact_id')->constrained();
            $t->unsignedInteger('service_lines')->default(0);
            $t->unsignedInteger('days_worked')->default(0);
            $t->decimal('share', 15, 2)->default(0); // the mechanic's share, already split
            $t->string('note')->nullable();
            $t->timestamps();
        });

        // A posted commission is payable to the mechanic until paid_at.
        Schema::create('workshop_commissions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->foreignId('period_id')->constrained();
            $t->foreignId('contact_id')->constrained();
            $t->unsignedInteger('service_lines');
            $t->unsignedInteger('days_worked');
            $t->decimal('share', 15, 2);
            $t->decimal('deductions', 15, 2)->default(0);
            $t->decimal('net', 15, 2);
            $t->timestamp('paid_at')->nullable();
            $t->timestamps();
            $t->unique(['period_id', 'contact_id']);
        });

        Schema::create('workshop_opnames', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number');
            $t->date('date');
            $t->string('counted_by')->nullable();
            $t->decimal('value', 15, 2)->default(0); // the adjustments' value
            $t->timestamps();
            $t->unique(['company_id', 'number']);
        });

        Schema::create('workshop_opname_lines', function (Blueprint $t) {
            $t->id();
            $t->foreignId('opname_id')->constrained('workshop_opnames')->cascadeOnDelete();
            $t->foreignId('item_id')->constrained();
            $t->decimal('system_qty', 15, 2);
            $t->decimal('counted_qty', 15, 2);
            $t->decimal('diff', 15, 2);
            $t->decimal('unit_cost', 15, 2)->default(0);
        });
    }

    public function down(): void
    {
        foreach (['workshop_opname_lines', 'workshop_opnames', 'workshop_commissions', 'workshop_mechanic_recaps', 'workshop_receipts',
            'workshop_line_mechanics', 'workshop_work_order_lines', 'workshop_work_order_mechanics', 'workshop_work_orders', 'workshop_vehicles'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
