<?php

namespace App\Services\Kantin;

use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Kantin\Sale;
use Illuminate\Database\Eloquent\Builder;

/**
 * Kantin kredit at pay time (user, 2026-10-30): the kantin only records kredit; whoever makes a pay run (driver slip,
 * partner settlement, mechanic commission) ticks, per person, whether that person's open kantin kredit up to the
 * period's end is deducted there. Ticked kredit becomes potong rows the pay run nets with the rest; the rest stays open.
 */
class Debts
{
    /** Open kantin kredit (any kantin company) of $contactIds dated up to $upTo. */
    private static function open(iterable $contactIds, string $upTo): Builder
    {
        return Sale::withoutGlobalScopes()->openCredit()->whereIn('contact_id', collect($contactIds))->where('date', '<=', $upTo);
    }

    /** [{id, label, amount}] of the people among $contactIds who owe the kantin, for the pay-run dialogs. */
    public static function people(iterable $contactIds, string $upTo): array
    {
        $owed = self::open($contactIds, $upTo)->groupBy('contact_id')->selectRaw('contact_id, SUM(total) amount')->pluck('amount', 'contact_id');

        return Contact::whereKey($owed->keys())->orderBy('code')->get()
            ->map(fn (Contact $c) => ['id' => $c->id, 'label' => $c->label, 'amount' => (float) $owed[$c->id]])->all();
    }

    /** Turn the person's open kantin kredit up to $upTo into open potong rows; the pay run being made settles them. */
    public static function include(int $contactId, string $upTo): void
    {
        foreach (self::open([$contactId], $upTo)->get() as $sale) {
            Deduction::create([
                'company_id' => $sale->company_id, 'contact_id' => $contactId, 'date' => $sale->date, 'amount' => $sale->total,
                'source' => 'kantin_sale', 'source_id' => $sale->id, 'note' => "Kantin {$sale->number}",
            ]);
            $sale->update(['paid_at' => now()]);
        }
    }
}
