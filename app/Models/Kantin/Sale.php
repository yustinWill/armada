<?php

namespace App\Models\Kantin;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Item;
use App\Models\User;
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
 * A canteen sale. Cash, credit (paid later in cash) or potong (a Deduction netted on the buyer's next slip).
 * Only a Kepala puts a sale on potong, at the till or later from credit (toPotong); potong_by/potong_at record who and when.
 */
#[Unguarded]
class Sale extends Model
{
    use BelongsToCompany;

    protected $table = 'kantin_sales';

    public const PAYMENTS = ['cash' => 'Tunai', 'credit' => 'Kredit', 'potong' => 'Potong gaji'];

    public const COLORS = ['cash' => 'success', 'credit' => 'warning', 'potong' => 'info'];

    protected function casts(): array
    {
        return ['date' => Day::class, 'total' => 'float', 'hpp' => 'float', 'paid_at' => 'datetime', 'potong_at' => 'datetime'];
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function potongBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'potong_by');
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

    /** "Tunai", "Kredit · belum dibayar", "Potong gaji · sudah dipotong"… (needs `deduction` loaded for potong). */
    public function statusLabel(): string
    {
        return self::PAYMENTS[$this->payment].match ($this->payment) {
            'credit' => $this->paid_at ? ' · lunas' : ' · belum dibayar',
            'potong' => $this->deduction?->settled_at ? ' · sudah dipotong' : ' · menunggu slip',
            default => '',
        };
    }

    /**
     * Ring up a sale at the goods' sell prices: number it, then post() it (stock out, potong row).
     *
     * @param  array{date: string, contact_id: ?int, payment: string, potong_by?: int}  $data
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
                'potong_by' => $data['potong_by'] ?? null,
                'potong_at' => isset($data['potong_by']) ? now() : null,
            ]);
            $prices = Item::withoutGlobalScopes()->whereKey(array_column($lines, 'item_id'))->pluck('sell_price', 'id');
            foreach ($lines as $l) {
                $sale->lines()->create(['item_id' => $l['item_id'], 'qty' => $l['qty'], 'price' => $prices[$l['item_id']]]);
            }
            $sale->post();

            return $sale;
        });
    }

    /** Post the stock out at moving-average HPP, store each line's cost, and (re)write the potong row. */
    public function post(): void
    {
        Stock::unpost('sale', $this->id);
        foreach ($this->lines()->with('item')->get() as $line) {
            $move = Stock::post($line->item, $this->date, -$line->qty, null, 'sale', $this->id, $this->number);
            $line->update(['cost' => $move?->unit_cost ?? 0, 'hpp' => -($move?->value ?? 0)]);
        }
        $this->update(['total' => $this->lines()->sum('amount'), 'hpp' => $this->lines()->sum('hpp')]);

        Deduction::where('source', 'kantin_sale')->where('source_id', $this->id)->whereNull('settled_at')->delete();
        if ($this->payment === 'potong') {
            $this->writeDeduction();
        }
    }

    /** A Kepala moves an unpaid credit sale to potong gaji: it is then netted on the buyer's next slip. */
    public function toPotong(int $userId): void
    {
        if ($this->payment !== 'credit' || $this->paid_at) {
            throw new RuntimeException("{$this->number} bukan kredit yang belum dibayar.");
        }
        $this->update(['payment' => 'potong', 'potong_by' => $userId, 'potong_at' => now()]);
        $this->writeDeduction();
    }

    private function writeDeduction(): void
    {
        Deduction::create([
            'company_id' => $this->company_id, 'contact_id' => $this->contact_id, 'date' => $this->date,
            'amount' => $this->total, 'source' => 'kantin_sale', 'source_id' => $this->id, 'note' => "Kantin {$this->number}",
        ]);
    }

    /** Cancel a sale: its stock comes back and its potong row goes, unless a slip already netted it. */
    public function void(): void
    {
        if (Deduction::where('source', 'kantin_sale')->where('source_id', $this->id)->whereNotNull('settled_at')->exists()) {
            throw new RuntimeException("{$this->number} sudah dipotong di slip, tidak bisa dibatalkan.");
        }
        Stock::unpost('sale', $this->id);
        Deduction::where('source', 'kantin_sale')->where('source_id', $this->id)->delete();
        $this->delete();
    }
}
