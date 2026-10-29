<?php

namespace App\Filament\App\Resources\Hauling\Expenses;

use App\Filament\App\Resources\Hauling\Expenses\Pages\ManageExpenses;
use App\Filament\App\Resources\Hauling\Pick;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Hauling\Trip;
use App\Services\Hauling\Periods;
use App\Services\Numbers;
use BackedEnum;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\Summarizers\Sum;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Biaya Lain: unexpected road costs per truck (toll, tyres, fines, towing) and Bengkel WSTA bills. */
class ExpenseResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $model = Expense::class;

    protected static ?string $slug = 'biaya';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedReceiptPercent;

    protected static ?string $modelLabel = 'biaya';

    protected static ?string $pluralModelLabel = 'biaya lain';

    protected static ?string $navigationLabel = 'Biaya Lain';

    protected static string|\UnitEnum|null $navigationGroup = 'Harian';

    protected static ?int $navigationSort = 3;

    public static function form(Schema $schema): Schema
    {
        return $schema->columns(2)->components([
            DatePicker::make('date')->label('Tanggal')->required()->default(now()),
            Pick::truck()->required()->live(),
            Select::make('kind')->label('Jenis')->options(Expense::KINDS)->required(),
            TextInput::make('amount')->label('Jumlah')->numeric()->prefix('Rp')->required()->minValue(1),
            Select::make('trip_id')->label('Ritase (opsional)')
                ->options(fn (Get $get) => $get('truck_id') ? Trip::where('truck_id', $get('truck_id'))->orderByDesc('date')->limit(20)->get()
                    ->mapWithKeys(fn (Trip $t) => [$t->id => "{$t->number} · {$t->date->format('j M')}"]) : []),
            TextInput::make('note')->label('Keterangan'),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('truck', 'trip'))
            ->defaultSort('date', 'desc')
            ->columns([
                TextColumn::make('number')->label('No.')->searchable()->toggleable(),
                TextColumn::make('date')->label('Tanggal')->date('j M Y')->sortable(),
                TextColumn::make('truck.code')->label('Truk')->searchable(),
                TextColumn::make('kind')->label('Jenis')->badge()->formatStateUsing(fn ($state) => Expense::KINDS[$state])
                    ->color(fn ($state) => $state === 'workshop' ? 'info' : 'gray'),
                TextColumn::make('trip.number')->label('Ritase')->placeholder('–')->toggleable(),
                TextColumn::make('note')->label('Keterangan')->searchable()->wrap(),
                TextColumn::make('amount')->label('Jumlah')->money('IDR', locale: 'id')->alignEnd()->sortable()
                    ->summarize(Sum::make()->money('IDR', locale: 'id')->label('')),
            ])
            ->filters([
                SelectFilter::make('period')->label('Periode')->options(fn () => Periods::options())
                    ->query(fn (Builder $query, array $data) => filled($data['value'] ?? null) && ($p = Periods::find($data['value']))
                        ? $query->whereBetween('date', [$p->starts_on->toDateString(), $p->ends_on->toDateString()]) : $query),
                SelectFilter::make('kind')->label('Jenis')->options(Expense::KINDS),
                SelectFilter::make('truck_id')->label('Truk')->relationship('truck', 'code')->searchable()->preload(),
            ])
            // a Bengkel WSTA job's bill follows its work order (WorkshopBilling); change it there
            ->recordActions([
                EditAction::make()->hidden(fn (Expense $record) => $record->work_order_id !== null),
                DeleteAction::make()->hidden(fn (Expense $record) => $record->work_order_id !== null),
            ]);
    }

    public static function create(array $data): Expense
    {
        return Expense::create($data + [
            'company_id' => Filament::getTenant()->id,
            'number' => Numbers::next(Expense::class, Filament::getTenant()->id, 'BL', $data['date']),
        ]);
    }

    public static function getPages(): array
    {
        return ['index' => ManageExpenses::route('/')];
    }
}
