<?php

namespace App\Services;

use App\Models\Item;
use App\Models\StockMovement;
use Illuminate\Support\Carbon;

/**
 * Quantity and moving-average cost (HPP) are sums over signed stock_movements, never a stored balance.
 * An in-movement carries its own cost; an out-movement is valued at the average up to its date.
 */
class Stock
{
    public static function post(Item $item, $date, float $qty, ?float $unitCost, string $source, ?int $sourceId = null, ?string $note = null): ?StockMovement
    {
        if ($item->kind === 'service' || $qty == 0) {
            return null;
        }
        $cost = $qty < 0 ? self::average($item, $date) : (float) $unitCost;

        return StockMovement::create([
            'company_id' => $item->company_id,
            'item_id' => $item->id,
            'date' => $date,
            'qty' => $qty,
            'unit_cost' => $cost,
            'value' => round($qty * $cost, 2),
            'source' => $source,
            'source_id' => $sourceId,
            'note' => $note,
        ]);
    }

    /** Drop a document's movements before re-posting it. */
    public static function unpost(string $source, int $sourceId): void
    {
        StockMovement::where('source', $source)->where('source_id', $sourceId)->delete();
    }

    public static function onHand(Item $item, $asOf = null): float
    {
        return (float) self::upTo($item, $asOf)->sum('qty');
    }

    /** Value ÷ quantity of everything up to $asOf; the item's buy price while nothing is on hand. */
    public static function average(Item $item, $asOf = null): float
    {
        $row = self::upTo($item, $asOf)->selectRaw('SUM(qty) q, SUM(value) v')->first();

        return $row->q > 0 ? round($row->v / $row->q, 2) : (float) $item->buy_price;
    }

    private static function upTo(Item $item, $asOf)
    {
        return StockMovement::withoutGlobalScopes()->where('item_id', $item->id)
            ->when($asOf, fn ($q) => $q->where('date', '<=', Carbon::parse($asOf)->toDateString()));
    }
}
