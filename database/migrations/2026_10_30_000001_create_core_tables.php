<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tables more than one perspective writes. Perspective-only tables live in their own
 * migrations (*_hauling_*, *_workshop_*, *_kantin_*).
 * Money is decimal(15,2); quantities decimal(15,2) too, because fuel is sold in liters.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('companies', function (Blueprint $t) {
            $t->id();
            $t->string('code', 8)->unique();
            $t->string('name');
            $t->string('short');
            $t->string('period_scheme')->default('half_month'); // half_month | two_weeks | weekly | monthly
            $t->timestamps();
        });

        Schema::table('users', function (Blueprint $t) {
            $t->boolean('is_owner')->default(false);
        });

        Schema::create('company_user', function (Blueprint $t) {
            $t->foreignId('company_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->primary(['company_id', 'user_id']);
        });

        Schema::create('periods', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('code'); // 2026-09-P2
            $t->string('name'); // Sep periode 2
            $t->date('starts_on');
            $t->date('ends_on');
            $t->timestamp('closed_at')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'code']);
        });

        // One contact master across companies, so a potong on the canteen reaches the driver's slip.
        Schema::create('contacts', function (Blueprint $t) {
            $t->id();
            $t->string('code')->unique();
            $t->string('name');
            $t->string('phone')->nullable();
            foreach (['customer', 'supplier', 'driver', 'mechanic', 'staff', 'partner'] as $role) {
                $t->boolean("is_{$role}")->default(false);
            }
            $t->string('note')->nullable();
            $t->timestamps();
        });

        Schema::create('items', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('code');
            $t->string('name');
            $t->string('kind')->default('goods'); // goods | part | service
            $t->string('unit')->default('pcs');
            $t->decimal('buy_price', 15, 2)->default(0);
            $t->decimal('sell_price', 15, 2)->default(0);
            $t->decimal('min_stock', 15, 2)->default(0);
            $t->timestamps();
            $t->unique(['company_id', 'code']);
        });

        // Signed movements: quantity on hand and moving-average cost are sums over these rows.
        Schema::create('stock_movements', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->foreignId('item_id')->constrained();
            $t->date('date');
            $t->decimal('qty', 15, 2);
            $t->decimal('unit_cost', 15, 2);
            $t->decimal('value', 15, 2);
            $t->string('source'); // opening | purchase | sale | work_order | adjustment
            $t->unsignedBigInteger('source_id')->nullable();
            $t->string('note')->nullable();
            $t->timestamps();
            $t->index(['item_id', 'date']);
            $t->index(['source', 'source_id']);
        });

        Schema::create('purchases', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained();
            $t->string('number');
            $t->string('supplier_invoice')->nullable();
            $t->date('date');
            $t->foreignId('contact_id')->constrained();
            $t->string('payment')->default('cash'); // cash | credit
            $t->date('due_on')->nullable();
            $t->decimal('total', 15, 2)->default(0);
            $t->string('note')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'number']);
        });

        Schema::create('purchase_lines', function (Blueprint $t) {
            $t->id();
            $t->foreignId('purchase_id')->constrained()->cascadeOnDelete();
            $t->foreignId('item_id')->constrained();
            $t->decimal('qty', 15, 2);
            $t->decimal('price', 15, 2);
            $t->decimal('amount', 15, 2);
        });

        // The potong ledger: a person or partner owes a company; netted on their next slip or settlement.
        Schema::create('deductions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('company_id')->constrained(); // the company that is owed
            $t->foreignId('contact_id')->constrained(); // who owes
            $t->date('date');
            $t->decimal('amount', 15, 2);
            $t->string('source'); // kantin_sale | work_order | ...
            $t->unsignedBigInteger('source_id')->nullable();
            $t->string('note')->nullable();
            $t->timestamp('settled_at')->nullable();
            $t->string('settled_by')->nullable(); // e.g. "slip:12" or "settlement:4"
            $t->timestamps();
            $t->index(['contact_id', 'settled_at']);
        });
    }

    public function down(): void
    {
        foreach (['deductions', 'purchase_lines', 'purchases', 'stock_movements', 'items', 'contacts', 'periods', 'company_user', 'companies'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('is_owner'));
    }
};
