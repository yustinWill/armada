<?php

namespace App\Filament\App\Resources\Hauling\Invoices\RelationManagers;

use App\Models\Hauling\InvoicePayment;
use Filament\Actions\CreateAction;
use Filament\Actions\DeleteAction;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Schemas\Schema;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;

/** Instalments; "Potong utang kita" settles part of the bill against what we owe the customer (they supply us too). */
class PaymentsRelationManager extends RelationManager
{
    protected static string $relationship = 'payments';

    protected static ?string $title = 'Pembayaran';

    public function form(Schema $schema): Schema
    {
        return $schema->columns(2)->components([
            DatePicker::make('date')->label('Tanggal')->required()->default(now()),
            Select::make('method')->label('Cara')->options(InvoicePayment::METHODS)->required()->default('transfer'),
            TextInput::make('amount')->label('Jumlah')->numeric()->prefix('Rp')->required()->minValue(1)
                ->default(fn () => $this->getOwnerRecord()->balance())
                ->maxValue(fn (?InvoicePayment $record) => $this->getOwnerRecord()->balance() + ($record?->amount ?? 0)),
            TextInput::make('note')->label('Catatan'),
        ]);
    }

    public function table(Table $table): Table
    {
        return $table
            ->defaultSort('date')
            ->columns([
                TextColumn::make('date')->label('Tanggal')->date('j M Y'),
                TextColumn::make('method')->label('Cara')->badge()->formatStateUsing(fn ($state) => InvoicePayment::METHODS[$state]),
                TextColumn::make('note')->label('Catatan'),
                TextColumn::make('amount')->label('Jumlah')->money('IDR', locale: 'id')->alignEnd(),
            ])
            ->headerActions([CreateAction::make()->label('Catat pembayaran')])
            ->recordActions([DeleteAction::make()]);
    }
}
