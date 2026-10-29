<?php

namespace App\Models\Workshop;

use App\Models\Contact;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Attributes\WithoutTimestamps;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One mechanic on one service line: a row of their work log. Written through WorkOrderLine::mechanics(). */
#[Unguarded]
#[WithoutTimestamps]
class LineMechanic extends Model
{
    protected $table = 'workshop_line_mechanics';

    protected function casts(): array
    {
        return ['share' => 'float'];
    }

    public function line(): BelongsTo
    {
        return $this->belongsTo(WorkOrderLine::class, 'line_id');
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }
}
