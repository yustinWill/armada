<?php

namespace App\Models\Kantin;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Item;
use App\Services\Numbers;
use App\Services\Stock;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * A canteen sale: cash or credit (user, 2026-10-30: the kantin never decides potong gaji). Credit is paid later in
 * cash, or deducted by a pay run whose maker ticked the buyer (Kantin\Debts writes its Deduction row and sets paid_at).
 */
#[Unguarded]
class Sale extends Model
{
    use BelongsToCompany, LockedByDate;

    protected $table = 'kantin_sales';

    public const PAYMENTS = ['cash' => 'Tunai', 'credit' => 'Kredit'];

    protected function casts(): array
    {
        return ['date' => Day::class, 'total' => 'float', 'hpp' => 'float', 'paid_at' => 'datetime'];
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(SaleLine::class);
    }

    public function deduction(): HasOne
    {
        return $this->hasOne(Deduction::class, 'source_id')->where('source', 'kantin_sale');
    }

    /** Credit sales not yet paid. */
    public function scopeOpenCredit(Builder $q): void
    {
        $q->where('payment', 'credit')->whereNull('paid_at');
    }

    public function getBuyerAttribute(): string
    {
        return $this->contact?->label ?? 'Umum';
    }

    /** "Tunai", "Kredit · belum dibayar", "Kredit · lunas", "Kredit · dipotong gaji" (needs `deduction` loaded). */
    public function statusLabel(): string
    {
        return self::PAYMENTS[$this->payment].match (true) {
            $this->payment !== 'credit' => '',
            (bool) $this->deduction => ' · dipotong gaji',
            (bool) $this->paid_at => ' · lunas',
            default => ' · belum dibayar',
        };
    }

    /**
     * Ring up a sale at the goods' sell prices: number it, then post() it (stock out).
     *
     * @param  array{date: string, contact_id: ?int, payment: string}  $data
     * @param  array<int, array{item_id: int, qty: float}>  $lines
     */
    public static function ring(int $companyId, array $data, array $lines): self
    {
        return DB::transaction(function () use ($companyId, $data, $lines) {
            $sale = self::create([
                'company_id' => $companyId,
                'number' => Numbers::next(self::class, $companyId, 'KS', $data['date']),
                'date' => $data['date'],
                'contact_id' => ($data['contact_id'] ?? null) ?: null,
                'payment' => $data['payment'],
            ]);
            $prices = Item::withoutGlobalScopes()->whereKey(array_column($lines, 'item_id'))->pluck('sell_price', 'id');
            foreach ($lines as $l) {
                $sale->lines()->create(['item_id' => $l['item_id'], 'qty' => $l['qty'], 'price' => $prices[$l['item_id']]]);
            }
            $sale->post();

            return $sale;
        });
    }

    /** Post the stock out at moving-average HPP and store each line's cost. */
    public function post(): void
    {
        Stock::unpost('sale', $this->id);
        foreach ($this->lines()->with('item')->get() as $line) {
            $move = Stock::post($line->item, $this->date, -$line->qty, null, 'sale', $this->id, $this->number);
            $line->update(['cost' => $move?->unit_cost ?? 0, 'hpp' => -($move?->value ?? 0)]);
        }
        $this->update(['total' => $this->lines()->sum('amount'), 'hpp' => $this->lines()->sum('hpp')]);
    }

    /** Cancel a sale: its stock comes back, unless a pay run already deducted it. */
    public function void(): void
    {
        if ($this->deduction()->exists()) {
            throw new RuntimeException("{$this->number} sudah dipotong gaji, tidak bisa dibatalkan.");
        }
        Stock::unpost('sale', $this->id);
        $this->delete();
    }
}
