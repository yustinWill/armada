<?php

namespace App\Filament\App\Pages\Kantin;

use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Kantin\Sale;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Facades\Filament;
use Filament\Pages\Page;
use Filament\Schemas\Components\EmbeddedTable;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Concerns\InteractsWithTable;
use Filament\Tables\Contracts\HasTable;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Contracts\Support\Htmlable;
use Illuminate\Database\Eloquent\Builder;

/** Open kantin credit and potong per person. Credit is paid here in cash; potong is netted by the person's next slip. */
class SiapaBerutang extends Page implements HasTable
{
    use ForCompanies;
    use InteractsWithTable;

    protected static array $companies = [Company::KANTIN];

    protected static ?string $slug = 'siapa-berutang';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedUserGroup;

    protected static ?string $navigationLabel = 'Siapa Berutang';

    protected static ?string $title = 'Siapa Berutang';

    protected static string|\UnitEnum|null $navigationGroup = 'Uang';

    protected static ?int $navigationSort = -7;

    public function content(Schema $schema): Schema
    {
        return $schema->components([EmbeddedTable::make()]);
    }

    private const CREDIT = "(SELECT COALESCE(SUM(s.total), 0) FROM kantin_sales s WHERE s.contact_id = contacts.id AND s.company_id = ? AND s.payment = 'credit' AND s.paid_at IS NULL)";

    private const POTONG = '(SELECT COALESCE(SUM(d.amount), 0) FROM deductions d WHERE d.contact_id = contacts.id AND d.company_id = ? AND d.settled_at IS NULL)';

    /** Contacts owing this company, with credit, potong and owed columns. */
    public static function owing(int $companyId): Builder
    {
        $c = self::CREDIT;
        $p = self::POTONG;

        return Contact::query()->select('contacts.*')
            ->selectRaw("{$c} AS credit, {$p} AS potong, {$c} + {$p} AS owed", array_fill(0, 4, $companyId))
            ->whereRaw("{$c} + {$p} > 0", [$companyId, $companyId]);
    }

    public function getSubheading(): string|Htmlable|null
    {
        $rows = self::owing(Filament::getTenant()->id)->get();
        $rp = fn ($v) => 'Rp '.number_format($v, 0, ',', '.');

        return "Total {$rp($rows->sum('owed'))} dari {$rows->count()} orang: kredit {$rp($rows->sum('credit'))} menunggu dibayar tunai, "
            ."potong gaji {$rp($rows->sum('potong'))} dipotong di slip berikutnya orang itu.";
    }

    public function table(Table $table): Table
    {
        $kt = fn () => Filament::getTenant()->id;
        $rp = fn () => fn ($state) => $state > 0 ? 'Rp '.number_format($state, 0, ',', '.') : '–';

        return $table
            ->query(fn () => self::owing($kt()))
            ->defaultSort('owed', 'desc')
            ->columns([
                TextColumn::make('label')->label('Nama')->searchable(['code', 'name']),
                TextColumn::make('kind')->label('Jenis')->badge()
                    ->state(fn (Contact $record) => $record->is_driver ? 'Sopir' : ($record->is_mechanic ? 'Mekanik' : 'Karyawan'))
                    ->color(fn ($state) => $state === 'Karyawan' ? 'gray' : 'info'),
                TextColumn::make('credit')->label('Kredit')->sortable()->alignEnd()->formatStateUsing($rp())->color('warning'),
                TextColumn::make('potong')->label('Potong gaji')->sortable()->alignEnd()->formatStateUsing($rp())->color('info'),
                TextColumn::make('owed')->label('Total')->sortable()->alignEnd()->formatStateUsing($rp())->weight('bold'),
                TextColumn::make('slip')->label('Dipotong di')->color('gray')
                    ->state(fn (Contact $record) => $record->potong > 0 ? ($record->is_driver ? 'Slip sopir berikutnya' : 'Slip gaji berikutnya') : '–'),
            ])
            ->filters([
                SelectFilter::make('kind')->label('Jenis')->options(['credit' => 'Ada kredit', 'potong' => 'Ada potong gaji'])
                    ->query(fn (Builder $query, array $data) => match ($data['value']) {
                        'credit' => $query->whereRaw(self::CREDIT.' > 0', [$kt()]),
                        'potong' => $query->whereRaw(self::POTONG.' > 0', [$kt()]),
                        default => $query,
                    }),
            ])
            ->recordAction('notes')
            ->recordActions([
                Action::make('notes')->label('Nota')->icon(Heroicon::OutlinedDocumentText)->color('gray')
                    ->modalHeading(fn (Contact $record) => "Utang {$record->label}")
                    ->modalContent(fn (Contact $record) => view('filament.kantin.debt-notes', [
                        'sales' => Sale::where('company_id', $kt())->where('contact_id', $record->id)
                            ->where(fn ($q) => $q->openCredit()->orWhereIn('id', Deduction::where('company_id', $kt())->where('source', 'kantin_sale')->open()->select('source_id')))
                            ->with('lines.item')->orderBy('date')->orderBy('number')->get(),
                        'other' => Deduction::where('company_id', $kt())->where('contact_id', $record->id)->open()->where('source', '!=', 'kantin_sale')->get(),
                    ]))
                    ->modalSubmitAction(false)->modalCancelActionLabel('Tutup'),
                Action::make('pay')->label('Terima pelunasan')->icon(Heroicon::OutlinedBanknotes)->color('success')
                    ->visible(fn (Contact $record) => $record->credit > 0)
                    ->requiresConfirmation()
                    ->modalHeading(fn (Contact $record) => "Pelunasan kredit {$record->label}")
                    ->modalDescription(fn (Contact $record) => 'Terima tunai Rp '.number_format($record->credit, 0, ',', '.').' untuk semua kredit kantin yang belum dibayar.')
                    ->successNotificationTitle('Pelunasan tersimpan')
                    ->action(function (Contact $record, Action $action) use ($kt) {
                        Sale::where('company_id', $kt())->where('contact_id', $record->id)->openCredit()->update(['paid_at' => now()]);
                        $action->success();
                    }),
            ]);
    }
}
