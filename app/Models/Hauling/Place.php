<?php

namespace App\Models\Hauling;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;

/** A pit (loading) or the port (unloading). */
#[Unguarded]
#[Table('hauling_places')]
class Place extends Model
{
    use BelongsToCompany;

    public const KINDS = ['pit' => 'Pit tambang', 'port' => 'Pelabuhan'];

    public function getLabelAttribute(): string
    {
        return "[{$this->code}] {$this->name}";
    }
}
