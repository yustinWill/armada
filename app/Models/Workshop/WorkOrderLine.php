<?php

namespace App\Models\Workshop;

use App\Models\Contact;
use App\Models\Item;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Attributes\WithoutTimestamps;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/** A part (qty × sell price, unit_cost = HPP at posting) or a service (fee, split between its mechanics). */
#[Unguarded]
#[WithoutTimestamps]
class WorkOrderLine extends Model
{
    protected $table = 'workshop_work_order_lines';

    protected static function booted(): void
    {
        static::saving(fn (WorkOrderLine $line) => $line->amount = round($line->qty * $line->price, 2));
    }

    protected function casts(): array
    {
        return ['qty' => 'float', 'price' => 'float', 'amount' => 'float', 'unit_cost' => 'float'];
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class);
    }

    public function mechanics(): BelongsToMany
    {
        return $this->belongsToMany(Contact::class, 'workshop_line_mechanics', 'line_id', 'contact_id')->withPivot('share');
    }
}
