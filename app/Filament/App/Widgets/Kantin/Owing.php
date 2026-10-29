<?php

namespace App\Filament\App\Widgets\Kantin;

use App\Filament\App\Pages\Kantin\SiapaBerutang;
use App\Models\Contact;
use Filament\Actions\Action;
use Filament\Facades\Filament;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Filament\Widgets\TableWidget;

class Owing extends TableWidget
{
    use KantinOnly;

    protected static ?int $sort = 1;

    public function table(Table $table): Table
    {
        $rp = fn ($state) => $state > 0 ? 'Rp '.number_format($state, 0, ',', '.') : '–';

        return $table
            ->heading('Siapa berutang')
            ->query(fn () => SiapaBerutang::owing(Filament::getTenant()->id))
            ->defaultSort('owed', 'desc')
            ->paginated([5])
            ->columns([
                TextColumn::make('label')->label('Nama'),
                TextColumn::make('credit')->label('Kredit')->alignEnd()->formatStateUsing($rp),
                TextColumn::make('potong')->label('Potong gaji')->alignEnd()->formatStateUsing($rp),
            ])
            ->recordUrl(fn (Contact $record) => SiapaBerutang::getUrl())
            ->headerActions([Action::make('all')->label('Semua')->link()->url(SiapaBerutang::getUrl())]);
    }
}
