<?php

namespace App\Models\Workshop;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Services\Stock;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

/** A physical stock count. Posting writes one adjustment per counted line that differs from the system. */
#[Unguarded]
class Opname extends Model
{
    use BelongsToCompany, LockedByDate;

    protected $table = 'workshop_opnames';

    protected function casts(): array
    {
        return ['date' => Day::class, 'value' => 'float'];
    }

    public function lines(): HasMany
    {
        return $this->hasMany(OpnameLine::class, 'opname_id');
    }

    /**
     * System quantity as of the count date, difference, and the adjustment at the average HPP of that date.
     * Called once after create; an opname is not edited (count again instead).
     */
    public function post(): void
    {
        Stock::unpost('adjustment', $this->id);
        foreach ($this->lines()->with('item')->get() as $line) {
            $system = $line->item->onHand($this->date);
            $cost = $line->item->averageCost($this->date);
            $line->update(['system_qty' => $system, 'diff' => $line->counted_qty - $system, 'unit_cost' => $cost]);
            Stock::post($line->item, $this->date, $line->diff, $cost, 'adjustment', $this->id, "{$this->number} · stok opname");
        }
        $this->update(['value' => $this->lines()->sum(DB::raw('diff * unit_cost'))]);
    }
}
