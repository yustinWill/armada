<?php

namespace App\Filament\App\Pages\Kantin;

use App\Filament\App\Resources\Kantin\Sales\SaleResource;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Item;
use App\Models\Kantin\Sale;
use App\Services\Numbers;
use BackedEnum;
use Filament\Facades\Filament;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\ToggleButtons;
use Filament\Infolists\Components\TextEntry;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Components\Utilities\Set;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\Summarizers\Sum;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Concerns\InteractsWithTable;
use Filament\Tables\Contracts\HasTable;
use Filament\Tables\Table;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Livewire\Attributes\Computed;

/**
 * The cashier: tap or search goods, pick the buyer (or none for umum), pick cash / credit / potong, F9.
 * Saving numbers the sale, posts stock out at moving-average HPP, and writes the potong Deduction.
 */
class Kasir extends Page implements HasTable
{
    use ForCompanies;
    use InteractsWithTable;

    protected static array $companies = [Company::KANTIN];

    protected static ?string $slug = 'kasir';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedCalculator;

    protected static ?string $navigationLabel = 'Kasir';

    protected static ?string $title = 'Kasir';

    protected static string|\UnitEnum|null $navigationGroup = 'Harian';

    protected static ?int $navigationSort = -9;

    protected string $view = 'filament.kantin.kasir';

    public ?array $data = [];

    /** [['id' => item id, 'qty' => n], …] in the order they were rung. */
    public array $cart = [];

    public string $search = '';

    public function mount(): void
    {
        $this->form->fill();
    }

    public function form(Schema $schema): Schema
    {
        return $schema->statePath('data')->columns(2)->components([
            Select::make('contact_id')->label('Pembeli')->placeholder('Umum (tunai)')->columnSpanFull()
                ->options(fn () => Contact::where(fn ($q) => $q->role('staff')->orWhere('is_driver', true)->orWhere('is_mechanic', true))
                    ->orderBy('code')->get()->mapWithKeys(fn (Contact $c) => [$c->id => $c->label]))
                ->searchable()->live()
                ->afterStateUpdated(fn ($state, Set $set) => $state || $set('payment', 'cash'))
                ->createOptionModalHeading('Pembeli baru')->createOptionForm([
                    TextInput::make('code')->label('Kode')->required()->unique('contacts', 'code'),
                    TextInput::make('name')->label('Nama')->required(),
                    Select::make('role')->label('Peran')->options(array_intersect_key(Contact::ROLES, array_flip(['staff', 'driver', 'mechanic'])))
                        ->default('staff')->required(),
                ])
                ->createOptionUsing(fn (array $data) => Contact::create(['code' => $data['code'], 'name' => $data['name'], "is_{$data['role']}" => true])->id),
            ToggleButtons::make('payment')->label('Pembayaran')->options(Sale::PAYMENTS)->colors(Sale::COLORS)
                ->inline()->required()->default('cash')->live()->columnSpanFull()
                ->disableOptionWhen(fn (string $value, Get $get) => $value !== 'cash' && ! $get('contact_id')),
            DatePicker::make('date')->label('Tanggal')->required()->default(now())->maxDate(now()),
            TextEntry::make('hint')->hiddenLabel()->color('gray')->columnSpanFull()->state(fn (Get $get) => $this->hint($get('contact_id'), $get('payment'))),
        ]);
    }

    private function hint($contactId, ?string $payment): string
    {
        if (! $contactId) {
            return 'Kredit dan potong gaji perlu pembeli.';
        }
        $kt = Filament::getTenant()->id;
        $credit = Sale::where('company_id', $kt)->where('contact_id', $contactId)->openCredit()->sum('total');
        $potong = Deduction::where('company_id', $kt)->where('contact_id', $contactId)->open()->sum('amount');
        $rp = fn ($v) => 'Rp '.number_format($v, 0, ',', '.');

        return match ($payment) {
            'potong' => 'Dipotong di slip berikutnya. ',
            'credit' => 'Masuk Siapa Berutang sampai dibayar tunai. ',
            default => '',
        }.($credit + $potong > 0 ? "Utang sekarang: kredit {$rp($credit)}, potong {$rp($potong)}." : 'Belum ada utang.');
    }

    /** The company's goods, best sellers first, with stock on hand. */
    #[Computed]
    public function items(): Collection
    {
        return Item::where('company_id', Filament::getTenant()->id)->where('kind', '!=', 'service')
            ->withSum('movements as on_hand', 'qty')
            ->addSelect(['sold' => DB::table('kantin_sale_lines')->selectRaw('COALESCE(SUM(qty), 0)')->whereColumn('item_id', 'items.id')])
            ->orderByDesc('sold')->orderBy('name')->get()->keyBy('id');
    }

    public function shown(): Collection
    {
        $t = mb_strtoupper(trim($this->search));

        return $t === '' ? $this->items : $this->items->filter(fn (Item $i) => str_contains($i->code, $t) || str_contains(mb_strtoupper($i->name), $t));
    }

    public function add(int $id, float $qty = 1): void
    {
        $row = collect($this->cart)->search(fn ($l) => $l['id'] === $id);
        $row === false ? $this->cart[] = ['id' => $id, 'qty' => $qty] : $this->cart[$row]['qty'] += $qty;
    }

    /** Enter in the search box: an exact code, else the first match. */
    public function addFirst(): void
    {
        $t = mb_strtoupper(trim($this->search));
        $item = $this->items->first(fn (Item $i) => $i->code === $t) ?? $this->shown()->first();
        if (! $item) {
            Notification::make()->warning()->title('Barang tidak ditemukan')->send();

            return;
        }
        $this->add($item->id);
        $this->search = '';
    }

    public function setQty(int $row, $qty): void
    {
        $qty = round((float) $qty, 2);
        if ($qty <= 0) {
            unset($this->cart[$row]);
            $this->cart = array_values($this->cart);
        } else {
            $this->cart[$row]['qty'] = $qty;
        }
    }

    public function total(): float
    {
        return collect($this->cart)->sum(fn ($l) => $l['qty'] * $this->items[$l['id']]->sell_price);
    }

    public function clear(): void
    {
        $this->cart = [];
        $this->search = '';
        $this->form->fill(['date' => $this->data['date'] ?? now(), 'payment' => 'cash']);
    }

    public function save(): void
    {
        $data = $this->form->getState();
        if (! $this->cart) {
            Notification::make()->warning()->title('Belum ada barang')->send();

            return;
        }
        if ($data['payment'] !== 'cash' && ! $data['contact_id']) {
            Notification::make()->warning()->title('Kredit dan potong gaji perlu pembeli')->send();

            return;
        }

        $sale = DB::transaction(function () use ($data) {
            $kt = Filament::getTenant()->id;
            $sale = Sale::create([
                'company_id' => $kt,
                'number' => Numbers::next(Sale::class, $kt, 'KS', $data['date']),
                'date' => $data['date'],
                'contact_id' => $data['contact_id'] ?: null,
                'payment' => $data['payment'],
            ]);
            foreach ($this->cart as $l) {
                $sale->lines()->create(['item_id' => $l['id'], 'qty' => $l['qty'], 'price' => $this->items[$l['id']]->sell_price]);
            }
            $sale->post();

            return $sale;
        });

        Notification::make()->success()->title("{$sale->number} tersimpan")
            ->body(Sale::PAYMENTS[$sale->payment].' · Rp '.number_format($sale->total, 0, ',', '.'))->send();
        unset($this->items); // stock on hand changed
        $this->clear();
        $this->dispatch('kasir-saved');
    }

    public function table(Table $table): Table
    {
        return $table
            ->heading(fn () => 'Penjualan '.Carbon::parse($this->data['date'] ?? now())->translatedFormat('j M Y'))
            ->query(fn () => Sale::query()->where('company_id', Filament::getTenant()->id)
                ->where('date', substr((string) ($this->data['date'] ?? now()->toDateString()), 0, 10))
                ->with('contact', 'lines.item', 'deduction'))
            ->defaultSort('number', 'desc')
            ->paginated([10, 25, 50])
            ->columns([
                TextColumn::make('number')->label('No.'),
                TextColumn::make('buyer')->label('Pembeli'),
                TextColumn::make('items')->label('Barang')->wrap()
                    ->state(fn (Sale $record) => $record->lines->map(fn ($l) => $l->item->name.' ×'.(float) $l->qty)->join(', ')),
                TextColumn::make('payment')->label('Bayar')->badge()->color(fn ($state) => Sale::COLORS[$state])
                    ->formatStateUsing(fn ($state) => Sale::PAYMENTS[$state]),
                TextColumn::make('total')->label('Total')->money('IDR', locale: 'id')->alignEnd()
                    ->summarize(Sum::make()->money('IDR', locale: 'id')->label('')),
            ])
            ->recordUrl(fn (Sale $record) => SaleResource::getUrl('view', ['record' => $record]))
            ->recordActions([SaleResource::voidAction()]);
    }
}
