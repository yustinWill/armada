<?php

namespace App\Filament\App\Resources\Shared\Items\RelationManagers;

use App\Models\StockMovement;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Kartu stok: every movement with the running quantity and value (window sums, so no per-row query). */
class MovementsRelationManager extends RelationManager
{
    protected static string $relationship = 'movements';

    protected static ?string $title = 'Kartu stok';

    public function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->select('stock_movements.*')
                ->selectRaw('SUM(qty) OVER (ORDER BY date, id) AS balance_qty, SUM(value) OVER (ORDER BY date, id) AS balance_value'))
            ->defaultSort(fn (Builder $query) => $query->orderBy('date')->orderBy('id'))
            ->paginated([25, 50, 'all'])
            ->columns([
                TextColumn::make('date')->label('Tanggal')->date('j M Y'),
                TextColumn::make('source')->label('Sumber')->badge()->formatStateUsing(fn ($state) => StockMovement::SOURCES[$state] ?? $state),
                TextColumn::make('note')->label('Dokumen')->searchable(),
                TextColumn::make('in')->label('Masuk')->state(fn (StockMovement $r) => $r->qty > 0 ? $r->qty : null)->numeric()->alignEnd(),
                TextColumn::make('out')->label('Keluar')->state(fn (StockMovement $r) => $r->qty < 0 ? -$r->qty : null)->numeric()->alignEnd(),
                TextColumn::make('unit_cost')->label('Harga pokok')->money('IDR', locale: 'id')->alignEnd(),
                TextColumn::make('balance_qty')->label('Saldo')->numeric()->alignEnd()->weight('bold'),
                TextColumn::make('avg')->label('HPP rata-rata')->alignEnd()
                    ->state(fn ($r) => $r->balance_qty > 0 ? $r->balance_value / $r->balance_qty : null)->money('IDR', locale: 'id'),
                TextColumn::make('balance_value')->label('Nilai saldo')->money('IDR', locale: 'id')->alignEnd(),
            ])
            ->filters([SelectFilter::make('source')->label('Sumber')->options(StockMovement::SOURCES)]);
    }
}
