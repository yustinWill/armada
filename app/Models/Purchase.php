<?php

namespace App\Models;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Services\Stock;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A purchase of parts or canteen goods. Its lines are the stock coming in. */
#[Unguarded]
class Purchase extends Model
{
    use BelongsToCompany;

    public const PAYMENTS = ['cash' => 'Tunai', 'credit' => 'Kredit'];

    protected function casts(): array
    {
        return ['date' => Day::class, 'due_on' => Day::class, 'total' => 'float'];
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PurchaseLine::class);
    }

    /** Recompute the total and re-post the stock-in rows (a pack line comes in as qty × pack size at price ÷ pack size); called after every save of the lines. */
    public function post(): void
    {
        $this->update(['total' => $this->lines()->sum('amount')]);
        Stock::unpost('purchase', $this->id);
        foreach ($this->lines()->with('item')->get() as $line) {
            Stock::post($line->item, $this->date, $line->qty * $line->pack_size, $line->price / $line->pack_size, 'purchase', $this->id, $this->number);
        }
    }
}
