<?php

namespace App\Filament\App\Resources\Hauling\Invoices;

use App\Filament\App\Resources\Hauling\Invoices\Pages\ListInvoices;
use App\Filament\App\Resources\Hauling\Invoices\Pages\ViewInvoice;
use App\Filament\App\Resources\Hauling\Invoices\RelationManagers\PaymentsRelationManager;
use App\Filament\App\Resources\Hauling\PeriodAction;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Hauling\Invoice;
use BackedEnum;
use Filament\Actions\ViewAction;
use Filament\Infolists\Components\RepeatableEntry;
use Filament\Infolists\Components\TextEntry;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\Summarizers\Sum;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\Filter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Tagihan Pelanggan: one invoice per customer per period, paid in instalments or offset against what we owe them. */
class InvoiceResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $model = Invoice::class;

    protected static ?string $slug = 'tagihan';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedDocumentText;

    protected static ?string $modelLabel = 'tagihan';

    protected static ?string $pluralModelLabel = 'tagihan pelanggan';

    protected static ?string $navigationLabel = 'Tagihan Pelanggan';

    protected static string|\UnitEnum|null $navigationGroup = 'Periode';

    protected static ?int $navigationSort = 3;

    protected static ?string $recordTitleAttribute = 'number';

    public static function infolist(Schema $schema): Schema
    {
        $money = fn (TextEntry $e) => $e->money('IDR', locale: 'id');

        return $schema->columns(1)->components([
            Section::make()->columns(4)->schema([
                TextEntry::make('customer.label')->label('Pelanggan')->columnSpan(2),
                TextEntry::make('date')->label('Tanggal')->date('j M Y'),
                TextEntry::make('due_on')->label('Jatuh tempo')->date('j M Y'),
                $money(TextEntry::make('amount')->label('Tagihan')),
                $money(TextEntry::make('paid')->label('Dibayar')->state(fn (Invoice $record) => $record->paid())),
                $money(TextEntry::make('balance')->label('Sisa')->state(fn (Invoice $record) => $record->balance())->weight('bold')
                    ->color(fn (Invoice $record) => $record->balance() > 0 ? 'danger' : 'success')),
                TextEntry::make('status')->label('Status')->badge()->state(fn (Invoice $record) => $record->status()),
            ]),
            Section::make('Rincian per rute')->schema([
                RepeatableEntry::make('by_route')->hiddenLabel()
                    ->state(fn (Invoice $record) => $record->trips->groupBy('route.code')->map(fn ($trips, $route) => [
                        'route' => $route, 'km' => (float) $trips->first()->km, 'trips' => $trips->count(),
                        'tonnes' => $trips->sum('billed_kg') / 1000, 'rate' => $trips->first()->rate_ton_km, 'amount' => $trips->sum('income'),
                    ])->values()->all())
                    ->table(collect(['Rute', 'Km', 'Ritase', 'Ton ditagih', 'Rp/ton-km', 'Jumlah'])->map(fn ($l) => RepeatableEntry\TableColumn::make($l))->all())
                    ->schema([
                        TextEntry::make('route'), TextEntry::make('km'), TextEntry::make('trips'), TextEntry::make('tonnes')->numeric(2),
                        $money(TextEntry::make('rate')), $money(TextEntry::make('amount')),
                    ]),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('customer', 'period')->withSum('payments', 'amount'))
            ->defaultSort('date', 'desc')
            ->columns([
                TextColumn::make('number')->label('No.')->searchable(),
                TextColumn::make('date')->label('Tanggal')->date('j M Y')->sortable(),
                TextColumn::make('customer.name')->label('Pelanggan')->searchable(),
                TextColumn::make('period.name')->label('Periode')->toggleable(),
                TextColumn::make('amount')->label('Tagihan')->money('IDR', locale: 'id')->alignEnd()
                    ->summarize(Sum::make()->money('IDR', locale: 'id')->label('')),
                TextColumn::make('payments_sum_amount')->label('Dibayar')->money('IDR', locale: 'id')->alignEnd()->default(0),
                TextColumn::make('balance')->label('Sisa')->state(fn (Invoice $record) => $record->balance())->money('IDR', locale: 'id')->alignEnd()
                    ->weight('bold')->color(fn ($state) => $state > 0 ? 'danger' : null),
                TextColumn::make('due_on')->label('Jatuh tempo')->date('j M Y')->sortable()
                    ->color(fn (Invoice $record) => $record->balance() > 0 && $record->due_on->isPast() ? 'danger' : null),
                TextColumn::make('status')->label('Status')->badge()->state(fn (Invoice $record) => $record->status())
                    ->color(fn (string $state) => ['Lunas' => 'success', 'Sebagian' => 'warning', 'Belum dibayar' => 'gray', 'Lewat jatuh tempo' => 'danger'][$state]),
            ])
            ->filters([
                Filter::make('open')->label('Belum lunas')->default()
                    ->query(fn (Builder $query) => $query->whereRaw('amount > (SELECT COALESCE(SUM(amount), 0) FROM hauling_invoice_payments p WHERE p.invoice_id = hauling_invoices.id)')),
            ])
            ->headerActions([PeriodAction::make('Buat tagihan periode', 'tagihan', fn ($period) => Invoice::generate($period))])
            ->recordActions([ViewAction::make()]);
    }

    public static function getRelations(): array
    {
        return [PaymentsRelationManager::class];
    }

    public static function getPages(): array
    {
        return ['index' => ListInvoices::route('/'), 'view' => ViewInvoice::route('/{record}')];
    }
}
