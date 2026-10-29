<?php

namespace App\Filament\App\Pages\Workshop\Widgets;

use App\Filament\App\Pages\Workshop\Receivables;
use App\Models\Deduction;
use App\Models\Workshop\Vehicle;
use Filament\Facades\Filament;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Filament\Widgets\TableWidget;

/** Mekari-style aging per customer: what is left on credit work orders by days past due, plus open potong. Lives on Piutang only. */
class ReceivableAging extends TableWidget
{
    public const BUCKETS = ['current' => 'Belum jatuh tempo', 'd30' => '1–30 hari', 'd60' => '31–60 hari', 'd90' => '61–90 hari', 'older' => '> 90 hari'];

    protected int|string|array $columnSpan = 'full';

    protected static ?string $heading = 'Umur piutang per pelanggan';

    public static function bucket(int $overdue): string
    {
        return match (true) {
            $overdue <= 0 => 'current', $overdue <= 30 => 'd30', $overdue <= 60 => 'd60', $overdue <= 90 => 'd90', default => 'older',
        };
    }

    private function rows(): array
    {
        $company = Filament::getTenant()->id;
        $rows = [];
        $add = function ($key, string $name, string $bucket, float $amount) use (&$rows) {
            $rows[$key] ??= ['contact' => $name, 'potong' => 0, 'total' => 0] + array_fill_keys(array_keys(self::BUCKETS), 0);
            $rows[$key][$bucket] += $amount;
            $rows[$key]['total'] += $amount;
        };
        foreach (Receivables::unpaid($company)->get() as $wo) {
            $add($wo->contact_id ?? 0, $wo->bill_to, self::bucket((int) $wo->due_on->diffInDays(today(), false)), $wo->total - $wo->paid);
        }
        foreach (Deduction::withoutGlobalScopes()->open()->where('company_id', $company)->with('contact')->get() as $d) {
            $add($d->contact_id, $d->contact->label, 'potong', $d->amount);
        }

        return collect($rows)->sortByDesc('total')->all();
    }

    public function table(Table $table): Table
    {
        $rp = fn ($state) => $state ? 'Rp '.number_format($state, 0, ',', '.') : '–';

        return $table
            ->records(fn () => $this->rows())
            ->paginated(false)
            ->description('Dihitung dari jatuh tempo per hari ini. '.Vehicle::HAULING.' = antar-perusahaan; potong ditutup di slip / settlement berikut.')
            ->columns([
                TextColumn::make('contact')->label('Pelanggan'),
                ...collect(self::BUCKETS)->map(fn ($label, $key) => TextColumn::make($key)->label($label)->alignEnd()->formatStateUsing($rp))->values(),
                TextColumn::make('potong')->label('Potong')->alignEnd()->formatStateUsing($rp),
                TextColumn::make('total')->label('Total')->alignEnd()->weight('bold')->formatStateUsing($rp),
            ]);
    }
}
