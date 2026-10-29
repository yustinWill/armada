<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use App\Services\Stock;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A part, a service or a canteen good of one company. Services carry no stock. */
#[Unguarded]
class Item extends Model
{
    use BelongsToCompany;

    public const KINDS = ['part' => 'Suku cadang', 'service' => 'Jasa', 'goods' => 'Barang'];

    protected function casts(): array
    {
        return ['buy_price' => 'float', 'sell_price' => 'float', 'min_stock' => 'float'];
    }

    public function getLabelAttribute(): string
    {
        return "[{$this->code}] {$this->name}";
    }

    public function movements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    public function onHand($asOf = null): float
    {
        return Stock::onHand($this, $asOf);
    }

    public function averageCost($asOf = null): float
    {
        return Stock::average($this, $asOf);
    }
}
