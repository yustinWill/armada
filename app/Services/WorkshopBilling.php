<?php

namespace App\Services;

use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Hauling\Truck;
use App\Models\Workshop\WorkOrder;
use Illuminate\Validation\ValidationException;

/**
 * Intercompany: a finished workshop job on a hauling truck (own or a partner's) is billed to Armada Hauling as that
 * truck's "Tagihan bengkel" expense, so it lands in truck P&L. A partner truck's cost reaches the partner through
 * that P&L in their settlement, never as a separate potong (that would charge them twice).
 */
class WorkshopBilling
{
    /** Create, update or drop the job's expense to match it; call after every post of an internal job. */
    public static function sync(WorkOrder $wo): void
    {
        $expense = Expense::withoutGlobalScopes()->where('work_order_id', $wo->id)->first();
        if ($wo->vehicle->type !== 'internal' || ! $wo->out_at || $wo->total <= 0) {
            $expense?->delete();

            return;
        }

        $truck = self::truck($wo->vehicle->code)
            ?? throw ValidationException::withMessages(['vehicle_id' => "Truk {$wo->vehicle->code} tidak ada di data Hauling; samakan kodenya dulu."]);
        $shop = Company::cached($wo->company_id);

        $values = [
            'company_id' => $truck->company_id, 'truck_id' => $truck->id, 'date' => $wo->date, 'kind' => 'workshop',
            'amount' => $wo->total, 'note' => "{$shop->name} {$wo->number}",
        ];
        $expense
            ? $expense->update($values)
            : Expense::create($values + ['work_order_id' => $wo->id, 'number' => Numbers::next(Expense::class, $truck->company_id, 'BL', $wo->date)]);
    }

    /** The hauling truck with this code, in whichever Hauling company runs it (a code is unique across them, TruckController). */
    public static function truck(string $code): ?Truck
    {
        return Truck::withoutGlobalScopes()->whereIn('company_id', Company::ofKind(Company::HAULING)->select('id'))->where('code', $code)->first();
    }
}
