<?php

namespace App\Services\Kantin;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Kantin\DayTotal;
use App\Models\Kantin\Sale;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/** Kantin laba kotor: sales − moving-average HPP, per day, from the cashier plus the sheet's day totals. */
class Report
{
    public const CREDIT = "(SELECT COALESCE(SUM(s.total), 0) FROM kantin_sales s WHERE s.contact_id = contacts.id AND s.company_id = ? AND s.payment = 'credit' AND s.paid_at IS NULL)";

    public const POTONG = '(SELECT COALESCE(SUM(d.amount), 0) FROM deductions d WHERE d.contact_id = contacts.id AND d.company_id = ? AND d.settled_at IS NULL)';

    /** Contacts owing this company (Siapa Berutang), with credit, potong and owed columns. */
    public static function owing(int $companyId): Builder
    {
        $c = self::CREDIT;
        $p = self::POTONG;

        return Contact::query()->select('contacts.*')
            ->selectRaw("{$c} AS credit, {$p} AS potong, {$c} + {$p} AS owed", array_fill(0, 4, $companyId))
            ->whereRaw("{$c} + {$p} > 0", [$companyId, $companyId]);
    }

    /** [date => ['date', 'count', 'amount', 'hpp', 'margin', 'sheet' => sheet amount]] between $from and $to, oldest first. */
    public static function days(Company $company, $from, $to): Collection
    {
        $range = [substr((string) $from, 0, 10), substr((string) $to, 0, 10)];
        $sales = Sale::withoutGlobalScopes()->where('company_id', $company->id)->whereBetween('date', $range)
            ->groupBy('date')->selectRaw('date, COUNT(*) n, SUM(total) amount, SUM(hpp) hpp')->toBase()->get();
        $sheet = DayTotal::withoutGlobalScopes()->where('company_id', $company->id)->whereBetween('date', $range)->toBase()->get();

        $days = [];
        foreach ([[$sales, 'n'], [$sheet, 'sales_count']] as [$rows, $count]) {
            foreach ($rows as $r) {
                $d = &$days[$r->date];
                $d ??= ['date' => $r->date, 'count' => 0, 'amount' => 0.0, 'hpp' => 0.0, 'sheet' => 0.0];
                $d['count'] += (int) $r->{$count};
                $d['amount'] += (float) $r->amount;
                $d['hpp'] += (float) $r->hpp;
                $count === 'sales_count' && $d['sheet'] += (float) $r->amount;
                unset($d);
            }
        }
        ksort($days);

        return collect($days)->map(fn ($d) => $d + ['margin' => $d['amount'] - $d['hpp']]);
    }

    /** Sum of days() rows. */
    public static function total(Collection $days): array
    {
        $t = ['days' => $days->count(), 'count' => $days->sum('count'), 'amount' => $days->sum('amount'), 'hpp' => $days->sum('hpp')];

        return $t + ['margin' => $t['amount'] - $t['hpp']];
    }

    /** The last date with any sale, so the sample (Sep 2026) still shows a "latest day". */
    public static function lastDay(Company $company): ?string
    {
        return collect([
            Sale::withoutGlobalScopes()->where('company_id', $company->id)->max('date'),
            DayTotal::withoutGlobalScopes()->where('company_id', $company->id)->max('date'),
        ])->filter()->max();
    }

    /** Goods whose buy price is above the sell price: usually a pack price typed against a per-piece sell price. */
    public static function overpriced(Company $company): Collection
    {
        return Item::withoutGlobalScopes()->where('company_id', $company->id)->where('kind', '!=', 'service')
            ->whereColumn('buy_price', '>', 'sell_price')->orderBy('name')->get();
    }
}
