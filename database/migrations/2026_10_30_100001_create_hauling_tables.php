<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Hauling: trucks carry coal from a pit to the port. A trip starts as a Surat Tugas (with the driver's
 * advance) and is completed with the weighbridge results; fuel claims, expenses, driver slips, partner
 * settlements and customer invoices all hang off trips.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('hauling_settings', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->unique()->constrained();
            $t->decimal('advance_pct', 5, 4)->default(0.2);         // paid to the driver at departure
            $t->decimal('fuel_tolerance_pct', 5, 4)->default(0.1);  // claim above standard liters by more = flagged
            $t->decimal('fuel_price_port', 15, 2)->default(0);      // Rp per liter at the port station
            $t->decimal('fuel_price_wsta', 15, 2)->default(0);      // Rp per liter from the workshop's tank
            $t->timestamps();
        });

        Schema::create('hauling_places', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('code');
            $t->string('name');
            $t->string('kind'); // pit | port
            $t->timestamps();
            $t->unique(['company_id', 'code']);
        });

        Schema::create('hauling_routes', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('code');
            $t->foreignId('origin_id')->constrained('hauling_places');
            $t->foreignId('destination_id')->constrained('hauling_places');
            $t->decimal('km', 8, 2);
            $t->decimal('standard_liters', 10, 2); // fuel one trip should take
            $t->decimal('default_wage', 15, 2)->default(0); // driver pay per trip when the truck has no own rate
            $t->timestamps();
            $t->unique(['company_id', 'code']);
        });

        Schema::create('trucks', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('code');
            $t->string('plate')->nullable();
            $t->string('model')->nullable();
            $t->foreignId('partner_id')->nullable()->constrained('contacts'); // null = own truck
            $t->date('in_service_on')->nullable(); // start of the truck's lifetime figures
            $t->decimal('leasing_per_period', 15, 2)->default(0);
            $t->decimal('leasing_left', 15, 2)->default(0);
            $t->decimal('dp_per_period', 15, 2)->default(0); // partner trucks: down-payment instalment
            $t->decimal('dp_left', 15, 2)->default(0);
            $t->boolean('active')->default(true);
            $t->timestamps();
            $t->unique(['company_id', 'code']);
        });

        Schema::create('hauling_wages', function (Blueprint $t) {
            $t->id();
            $t->foreignId('route_id')->constrained('hauling_routes')->cascadeOnDelete();
            $t->foreignId('truck_id')->constrained()->cascadeOnDelete();
            $t->decimal('amount', 15, 2);
            $t->unique(['route_id', 'truck_id']);
        });

        Schema::create('hauling_rates', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->foreignId('customer_id')->constrained('contacts');
            $t->date('valid_from');
            $t->decimal('rate_ton_km', 15, 2);
            $t->string('weight_basis')->default('destination'); // destination | pit | lowest
            $t->decimal('shrink_tolerance_pct', 5, 4)->default(0.005);
            $t->timestamps();
            $t->unique(['customer_id', 'valid_from']);
        });

        Schema::create('hauling_fuel_claims', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number');
            $t->date('date');
            $t->foreignId('truck_id')->constrained();
            $t->foreignId('driver_id')->constrained('contacts');
            $t->decimal('port_liters', 10, 2)->default(0);
            $t->decimal('wsta_liters', 10, 2)->default(0);
            $t->decimal('port_price', 15, 2)->default(0);
            $t->decimal('wsta_price', 15, 2)->default(0);
            $t->decimal('standard_liters', 10, 2)->default(0); // sum over the claimed trips
            $t->decimal('amount', 15, 2)->default(0);
            $t->string('status')->default('pending'); // pending | approved | deducted
            $t->foreignId('deduction_id')->nullable()->constrained('deductions')->nullOnDelete();
            $t->string('note')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'number']);
        });

        Schema::create('hauling_slips', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number');
            $t->foreignId('period_id')->constrained();
            $t->foreignId('driver_id')->constrained('contacts');
            $t->unsignedInteger('trip_count')->default(0);
            $t->decimal('wages', 15, 2)->default(0);
            $t->decimal('advances', 15, 2)->default(0);
            $t->decimal('deductions', 15, 2)->default(0);
            $t->decimal('net', 15, 2)->default(0);
            $t->timestamp('paid_at')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'number']);
            $t->unique(['period_id', 'driver_id']);
        });

        Schema::create('hauling_settlements', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number');
            $t->foreignId('period_id')->constrained();
            $t->foreignId('partner_id')->constrained('contacts');
            $t->json('lines'); // per truck: TruckProfit row at the time of settling
            $t->decimal('profit', 15, 2)->default(0);       // sum of the trucks' period profit
            $t->decimal('carried_loss', 15, 2)->default(0); // the previous settlement's negative result
            $t->decimal('dp', 15, 2)->default(0);
            $t->decimal('deductions', 15, 2)->default(0);   // open potong of the partner
            $t->decimal('net', 15, 2)->default(0);          // < 0 = carried to the next period
            $t->timestamp('paid_at')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'number']);
            $t->unique(['period_id', 'partner_id']);
        });

        Schema::create('hauling_invoices', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number');
            $t->date('date');
            $t->date('due_on');
            $t->foreignId('customer_id')->constrained('contacts');
            $t->foreignId('period_id')->nullable()->constrained();
            $t->decimal('amount', 15, 2)->default(0);
            $t->string('note')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'number']);
        });

        Schema::create('hauling_invoice_payments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('invoice_id')->constrained('hauling_invoices')->cascadeOnDelete();
            $t->date('date');
            $t->string('method'); // transfer | cash | offset (paid with what we owe the customer)
            $t->decimal('amount', 15, 2);
            $t->string('note')->nullable();
            $t->timestamps();
        });

        // A trip is a Surat Tugas until its weights come in; then it earns income.
        Schema::create('hauling_trips', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number'); // ST-2610-0001
            $t->date('date');
            $t->foreignId('truck_id')->constrained();
            $t->foreignId('driver_id')->constrained('contacts');
            $t->foreignId('route_id')->constrained('hauling_routes');
            $t->foreignId('customer_id')->constrained('contacts');
            $t->string('do_number')->nullable();
            $t->string('status')->default('open'); // open | done | cancelled
            // copied when issued, so later master changes don't rewrite history
            $t->decimal('km', 8, 2);
            $t->decimal('standard_liters', 10, 2);
            $t->decimal('wage', 15, 2);
            $t->decimal('advance', 15, 2);
            $t->decimal('rate_ton_km', 15, 2);
            $t->string('weight_basis');
            $t->decimal('shrink_tolerance_pct', 5, 4);
            // filled when done
            $t->decimal('pit_kg', 12, 2)->nullable();
            $t->decimal('destination_kg', 12, 2)->nullable();
            $t->decimal('billed_kg', 12, 2)->nullable();
            $t->decimal('income', 15, 2)->default(0);
            $t->foreignId('fuel_claim_id')->nullable()->constrained('hauling_fuel_claims')->nullOnDelete();
            $t->foreignId('slip_id')->nullable()->constrained('hauling_slips')->nullOnDelete();
            $t->foreignId('invoice_id')->nullable()->constrained('hauling_invoices')->nullOnDelete();
            $t->timestamps();
            $t->unique(['company_id', 'number']);
            $t->index(['company_id', 'date']);
            $t->index(['truck_id', 'date']);
        });

        Schema::create('hauling_expenses', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number');
            $t->date('date');
            $t->foreignId('truck_id')->constrained();
            $t->foreignId('trip_id')->nullable()->constrained('hauling_trips')->nullOnDelete();
            $t->string('kind'); // see Expense::KINDS; 'workshop' = a Bengkel WSTA bill
            $t->decimal('amount', 15, 2);
            $t->string('note')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'number']);
            $t->index(['truck_id', 'date']);
        });
    }

    public function down(): void
    {
        foreach (['hauling_expenses', 'hauling_trips', 'hauling_invoice_payments', 'hauling_invoices', 'hauling_settlements',
            'hauling_slips', 'hauling_fuel_claims', 'hauling_rates', 'hauling_wages', 'trucks', 'hauling_routes',
            'hauling_places', 'hauling_settings'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
