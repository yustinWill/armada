<?php

namespace App\Models\Hauling;

use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Period;
use App\Services\Hauling\TruckProfit;
use App\Services\Kantin\Debts;
use App\Services\Numbers;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

/**
 * A truck partner's period result: their trucks' profit + the previous settlement's loss − the DP instalment
 * − their open potong. A negative net is not paid; it carries into the next settlement.
 */
#[Unguarded]
#[Table('hauling_settlements')]
class Settlement extends Model
{
    use BelongsToCompany, LockedByDate;

    public function lockDate(): ?CarbonInterface
    {
        return Period::withoutGlobalScopes()->find($this->period_id)?->ends_on; // a period's document is dated its last day
    }

    protected function casts(): array
    {
        return ['lines' => 'array', 'profit' => 'float', 'carried_loss' => 'float', 'dp' => 'float', 'deductions' => 'float', 'net' => 'float', 'paid_at' => 'datetime'];
    }

    /**
     * A Mitra truck's cost or claim in a period whose settlement is made is refused (user, 2026-11-16/17): the settlement
     * is a copy of that period's laba, so it would never reach the partner (or, deleted, stay charged).
     */
    public static function refuseIfCovers(Model $record, string $what): void
    {
        $truck = $record->truck_id ? Truck::withoutGlobalScopes()->with('partner')->find($record->truck_id) : null;
        if (! $truck?->partner_id || ! $record->date) {
            return;
        }
        $day = $record->date->toDateString();
        $settlement = static::withoutGlobalScopes()->where('partner_id', $truck->partner_id)
            ->whereHas('period', fn ($q) => $q->withoutGlobalScopes()->where('company_id', $record->company_id)->where('starts_on', '<=', $day)->where('ends_on', '>=', $day))->first();
        abort_if((bool) $settlement, 409, "{$what} truk {$truck->code} tanggal {$record->date->translatedFormat('j M Y')} sudah masuk settlement {$settlement?->number} ({$truck->partner->name}), "
            .'jadi tidak bisa ditambah, diubah atau dihapus. Catat koreksinya di periode berjalan.');
    }

    /** Where today's Laba per Truk differs from this copy: [{truck, field, saved, now}]; empty when they agree. */
    public function gaps(): array
    {
        $now = TruckProfit::forPeriod($this->period, carry: false);

        return collect($this->lines)->flatMap(fn ($line) => collect(['income', 'wages', 'fuel', 'workshop', 'other', 'leasing'])
            ->map(fn ($field) => ['truck' => $line['truck'] ?? '', 'field' => $field, 'saved' => (float) ($line[$field] ?? 0), 'now' => (float) ($now[$line['truck_id']][$field] ?? 0)])
            ->filter(fn ($g) => abs($g['now'] - $g['saved']) > 0.5))->values()->all();
    }

    /** Settlements for every partner not yet settled in the period; $kantin = partners whose open kantin kredit is deducted too. */
    public static function generate(Period $period, array $kantin = []): int
    {
        return DB::transaction(function () use ($period, $kantin) {
            $made = 0;
            $rows = TruckProfit::forPeriod($period, carry: false)->reject(fn ($r) => $r['own'])->groupBy('partner_id');
            foreach ($rows as $partnerId => $lines) {
                if (static::where('period_id', $period->id)->where('partner_id', $partnerId)->exists()) {
                    continue;
                }
                $previous = static::where('partner_id', $partnerId)->whereHas('period', fn ($query) => $query->where('ends_on', '<', $period->starts_on->toDateString()))
                    ->latest('id')->first();
                $carried = $previous && $previous->net < 0 ? $previous->net : 0;
                $trucks = Truck::whereIn('id', $lines->pluck('truck_id'))->get();
                $instalment = fn (Truck $t) => min($t->dp_per_month * $period->monthShare(), $t->dp_left); // a monthly DP: half in a half-month period
                $dp = $trucks->sum($instalment);
                $trucks->each(fn (Truck $t) => $t->decrement('dp_left', $instalment($t)));
                if (in_array($partnerId, $kantin)) {
                    Debts::include($partnerId, $period->ends_on->toDateString());
                }
                $open = Deduction::withoutGlobalScopes()->open()->where('contact_id', $partnerId)->where('date', '<=', $period->ends_on->toDateString())->get();
                $profit = $lines->sum('profit');
                $settlement = static::create([
                    'company_id' => $period->company_id, 'period_id' => $period->id, 'partner_id' => $partnerId,
                    'number' => Numbers::next(self::class, $period->company_id, 'SM', $period->ends_on),
                    'lines' => $lines->values()->all(), 'profit' => $profit, 'carried_loss' => $carried, 'dp' => $dp,
                    'deductions' => $open->sum('amount'), 'net' => $profit + $carried - $dp - $open->sum('amount'),
                ]);
                Deduction::withoutGlobalScopes()->whereIn('id', $open->pluck('id'))->update(['settled_at' => now(), 'settled_by' => "settlement:{$settlement->id}"]);
                $made++;
            }

            return $made;
        });
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(Period::class);
    }

    public function partner(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'partner_id');
    }
}
