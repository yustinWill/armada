<?php

namespace App\Filament\App\Resources\Shared\Periods;

use App\Filament\App\Resources\Shared\Periods\Pages\ManagePeriods;
use App\Models\Period;
use BackedEnum;
use Filament\Actions\EditAction;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;

/** The company's pay and settlement periods (default 1–15 and 16–end of month). */
class PeriodResource extends Resource
{
    protected static ?string $model = Period::class;

    protected static ?string $slug = 'periode';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedCalendarDays;

    protected static ?string $modelLabel = 'periode';

    protected static ?string $navigationLabel = 'Periode';

    protected static string|\UnitEnum|null $navigationGroup = 'Pengaturan';

    public static function form(Schema $schema): Schema
    {
        return $schema->columns(2)->components([
            TextInput::make('code')->label('Kode')->required()->placeholder('2026-11-P1'),
            TextInput::make('name')->label('Nama')->required()->placeholder('Nov periode 1'),
            DatePicker::make('starts_on')->label('Mulai')->required(),
            DatePicker::make('ends_on')->label('Sampai')->required()->afterOrEqual('starts_on'),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->defaultSort('starts_on', 'desc')
            ->columns([
                TextColumn::make('name')->label('Periode')->searchable(),
                TextColumn::make('starts_on')->label('Mulai')->date('j M Y'),
                TextColumn::make('ends_on')->label('Sampai')->date('j M Y'),
                TextColumn::make('days')->label('Hari')->numeric()
                    ->state(fn (Period $p) => $p->starts_on->diffInDays($p->ends_on) + 1),
                TextColumn::make('closed_at')->label('Status')->badge()
                    ->state(fn (Period $p) => $p->closed_at ? 'Ditutup' : 'Terbuka')
                    ->color(fn (string $state) => $state === 'Ditutup' ? 'gray' : 'success'),
            ])
            ->recordActions([EditAction::make()]);
    }

    public static function getPages(): array
    {
        return ['index' => ManagePeriods::route('/')];
    }
}
