<?php

namespace App\Filament\App\Pages\Workshop;

use App\Filament\App\Pages\Workshop\Widgets\ReceivableAging;
use App\Filament\App\Resources\Workshop\WorkOrders\WorkOrderResource;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Workshop\WorkOrder;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Facades\Filament;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\TextInput;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Filament\Schemas\Components\EmbeddedTable;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Concerns\InteractsWithTable;
use Filament\Tables\Contracts\HasTable;
use Filament\Tables\Filters\TernaryFilter;
use Filament\Tables\Grouping\Group;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Credit work orders with their instalments and age; potong rows are in the aging above until a slip nets them. */
class Receivables extends Page implements HasTable
{
    use ForCompanies;
    use InteractsWithTable;

    protected static array $companies = [Company::WORKSHOP];

    protected static ?string $slug = 'piutang';

    protected static ?string $title = 'Piutang';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedReceiptPercent;

    protected static string|\UnitEnum|null $navigationGroup = 'Bengkel';

    protected static ?int $navigationSort = 4;

    private const LEFT = 'workshop_work_orders.total > (SELECT COALESCE(SUM(r.amount), 0) FROM workshop_receipts r WHERE r.work_order_id = workshop_work_orders.id)';

    /** Finished credit work orders with `paid` summed. */
    public static function credit(int $companyId): Builder
    {
        return WorkOrder::where('company_id', $companyId)->done()->where('payment', 'credit')
            ->with('vehicle', 'contact')->withSum('receipts as paid', 'amount');
    }

    public static function unpaid(int $companyId): Builder
    {
        return self::credit($companyId)->whereRaw(self::LEFT);
    }

    public function content(Schema $schema): Schema
    {
        return $schema->components([
            ...$this->getWidgetsSchemaComponents([ReceivableAging::class]),
            Section::make('Per faktur')->description('Kredit = '.WorkOrder::CREDIT_DAYS.' hari dari tanggal keluar, kecuali diisi lain di WO.')
                ->schema([EmbeddedTable::make()]),
        ]);
    }

    public function table(Table $table): Table
    {
        return $table
            ->query(self::credit(Filament::getTenant()->id))
            ->defaultSort('date')
            ->defaultGroup(Group::make('contact_id')->label('Pelanggan')->collapsible()
                ->getTitleFromRecordUsing(fn (WorkOrder $record) => $record->bill_to))
            ->columns([
                TextColumn::make('number')->label('WO')->searchable()->color('primary')
                    ->url(fn (WorkOrder $record) => WorkOrderResource::getUrl('view', ['record' => $record])),
                TextColumn::make('vehicle.code')->label('Kendaraan')->searchable(),
                TextColumn::make('date')->label('Tanggal')->date('j M Y')->sortable(),
                TextColumn::make('due_on')->label('Jatuh tempo')->date('j M Y')->sortable(),
                TextColumn::make('total')->label('Total')->money('IDR', locale: 'id')->alignEnd(),
                TextColumn::make('paid')->label('Dibayar')->money('IDR', locale: 'id')->alignEnd()->placeholder('–'),
                TextColumn::make('left')->label('Sisa')->money('IDR', locale: 'id')->alignEnd()->weight('bold')
                    ->state(fn (WorkOrder $record) => $record->total - $record->paid),
                TextColumn::make('age')->label('Umur')->badge()
                    ->state(function (WorkOrder $record) {
                        $late = (int) $record->due_on->diffInDays(today(), false);

                        return $record->total <= $record->paid ? 'Lunas' : ($late > 0 ? "lewat {$late} hari" : ($late === 0 ? 'jatuh tempo hari ini' : (-$late).' hari lagi'));
                    })
                    ->color(fn ($state) => $state === 'Lunas' ? 'success' : (str_starts_with($state, 'lewat') ? 'danger' : 'gray')),
            ])
            ->filters([
                TernaryFilter::make('open')->label('Belum lunas')->default(true)
                    ->queries(true: fn (Builder $query) => $query->whereRaw(self::LEFT), false: fn (Builder $query) => $query->whereRaw('NOT ('.self::LEFT.')')),
            ])
            ->recordActions([
                Action::make('receive')->label('Catat bayar')->icon(Heroicon::OutlinedBanknotes)
                    ->visible(fn (WorkOrder $record) => $record->total > $record->paid)
                    ->modalHeading(fn (WorkOrder $record) => "Terima pembayaran · {$record->number}")
                    ->schema(fn (WorkOrder $record) => [
                        DatePicker::make('date')->label('Tanggal')->required()->default(today()),
                        TextInput::make('amount')->label('Jumlah')->numeric()->required()->prefix('Rp')
                            ->minValue(1)->maxValue($record->total - $record->paid)->default($record->total - $record->paid),
                        TextInput::make('note')->label('Catatan')->placeholder('Mis. transfer BCA'),
                    ])
                    ->action(function (WorkOrder $record, array $data) {
                        $record->receipts()->create($data);
                        Notification::make()->success()->title('Pembayaran tercatat.')->send();
                        $this->redirect(static::getUrl()); // the aging widget is its own component
                    }),
            ]);
    }
}
