<?php

namespace App\Models\Hauling;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\Contact;
use App\Models\Period;
use App\Services\Numbers;
use App\Support\BusinessTime;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

/** A customer's bill for a period's finished trips; paid in instalments or offset against what we owe them. */
#[Unguarded]
#[Table('hauling_invoices')]
class Invoice extends Model
{
    use BelongsToCompany, LockedByDate;

    public const DUE_DAYS = 30;

    protected function casts(): array
    {
        return ['date' => Day::class, 'due_on' => Day::class, 'amount' => 'float'];
    }

    public static function generate(Period $period): int
    {
        return DB::transaction(function () use ($period) {
            $trips = Trip::withoutGlobalScopes()->where('company_id', $period->company_id)->where('status', 'done')
                ->whereNull('invoice_id')->whereNull('source')->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])->get()->groupBy('customer_id');
            foreach ($trips as $customerId => $list) {
                $invoice = static::create([
                    'company_id' => $period->company_id, 'period_id' => $period->id, 'customer_id' => $customerId,
                    'number' => Numbers::next(self::class, $period->company_id, 'INV', $period->ends_on),
                    'date' => $period->ends_on, 'due_on' => $period->ends_on->copy()->addDays(self::DUE_DAYS),
                    'amount' => $list->sum('income'),
                ]);
                Trip::whereIn('id', $list->pluck('id'))->update(['invoice_id' => $invoice->id]);
            }

            return $trips->count();
        });
    }

    public function paid(): float
    {
        return (float) ($this->payments_sum_amount ?? $this->payments()->sum('amount'));
    }

    public function balance(): float
    {
        return round($this->amount - $this->paid(), 2);
    }

    public function status(): string
    {
        return $this->balance() <= 0 ? 'Lunas' : ($this->paid() > 0 ? 'Sebagian' : ($this->due_on->lte(BusinessTime::today()) ? 'Lewat jatuh tempo' : 'Belum dibayar'));
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'customer_id');
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(Period::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(InvoicePayment::class);
    }

    public function trips(): HasMany
    {
        return $this->hasMany(Trip::class);
    }
}
