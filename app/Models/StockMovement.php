<?php

namespace App\Models;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Written only through App\Services\Stock. */
#[Unguarded]
class StockMovement extends Model
{
    use BelongsToCompany, LockedByDate;

    public const SOURCES = [
        'opening' => 'Saldo awal',
        'purchase' => 'Pembelian',
        'sale' => 'Penjualan',
        'work_order' => 'Work order',
        'adjustment' => 'Penyesuaian',
    ];

    protected function casts(): array
    {
        return ['date' => Day::class, 'qty' => 'float', 'unit_cost' => 'float', 'value' => 'float'];
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class);
    }
}
