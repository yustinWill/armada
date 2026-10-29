<?php

namespace App\Filament\App\Pages\Workshop;

use App\Filament\App\Resources\Workshop\WorkOrders\WorkOrderResource;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Period;
use App\Models\Workshop\LineMechanic;
use App\Models\Workshop\WorkOrder;
use App\Services\Workshop\Commissions;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Facades\Filament;
use Filament\Forms\Components\Select;
use Filament\Infolists\Components\TextEntry;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Filament\Schemas\Components\EmbeddedTable;
use Filament\Schemas\Components\Grid;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Text;
use Filament\Schemas\Schema;
use Filament\Support\Enums\FontWeight;
use Filament\Support\Enums\TextSize;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Concerns\InteractsWithTable;
use Filament\Tables\Contracts\HasTable;
use Filament\Tables\Enums\FiltersLayout;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/** Who is on which vehicle now, vehicles waiting for a mechanic, occupancy this period, and each mechanic's work log. */
class MechanicBoard extends Page implements HasTable
{
    use ForCompanies;
    use InteractsWithTable;

    protected static array $companies = [Company::WORKSHOP];

    protected static ?string $slug = 'papan-mekanik';

    protected static ?string $title = 'Papan Mekanik';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedViewColumns;

    protected static string|\UnitEnum|null $navigationGroup = 'Bengkel';

    protected static ?int $navigationSort = 2;

    private function tenantId(): int
    {
        return Filament::getTenant()->id;
    }

    /** @return Collection<WorkOrder> */
    private function open(): Collection
    {
        return once(fn () => WorkOrder::where('company_id', $this->tenantId())->open()->with('vehicle', 'mechanics')->orderBy('in_at')->get());
    }

    private static function stat(string $label, string $value, ?string $sub = null): Section
    {
        return Section::make($label)->description($sub)->compact()
            ->schema([Text::make($value)->size(TextSize::Large)->weight(FontWeight::Bold)]);
    }

    public function content(Schema $schema): Schema
    {
        $open = $this->open();
        $mechanics = Contact::role('mechanic')->orderBy('code')->get();
        $period = Commissions::defaultPeriod($this->tenantId());
        $occupancy = $period ? Commissions::forPeriod($period)->pluck('occupancy', 'id') : collect();
        $current = fn (Contact $m) => $open->first(fn (WorkOrder $wo) => $wo->mechanics->contains($m));
        $idle = $mechanics->reject($current);
        $waiting = $open->filter(fn (WorkOrder $wo) => $wo->mechanics->isEmpty());
        $pct = fn ($v) => number_format($v * 100, 0).'%';

        return $schema->components([
            Grid::make(['default' => 2, 'lg' => 4])->schema([
                self::stat('Mekanik sibuk', ($mechanics->count() - $idle->count()).' / '.$mechanics->count(),
                    $idle->isEmpty() ? 'Semua sedang bekerja' : 'Idle: '.$idle->pluck('name')->implode(', ')),
                self::stat('Kendaraan menunggu', (string) $waiting->count(),
                    $waiting->isEmpty() ? 'Tidak ada antrean' : 'Paling lama sejak '.$waiting->first()->in_at->translatedFormat('j M H:i')),
                self::stat('Di bengkel', (string) $open->count(), 'work order belum keluar'),
                self::stat('Okupansi rata-rata', $pct($occupancy->avg() ?? 0), $period?->name),
            ]),
            Section::make('Kendaraan menunggu mekanik')->compact()->visible($waiting->isNotEmpty())
                ->description('Tugaskan lewat tombol "Tugaskan mekanik" di atas.')
                ->schema($waiting->map(fn (WorkOrder $wo) => TextEntry::make("wait{$wo->id}")->label($wo->vehicle->code)->hiddenLabel()
                    ->state("{$wo->vehicle->code} · {$wo->complaint}")->weight(FontWeight::Bold)
                    ->belowContent("{$wo->number} · masuk {$wo->in_at->translatedFormat('j M H:i')}")
                    ->url(WorkOrderResource::getUrl('view', ['record' => $wo])))->all()),
            Grid::make(['default' => 1, 'md' => 2, 'xl' => 3])->schema($mechanics->map(function (Contact $m) use ($current, $occupancy, $pct) {
                $wo = $current($m);

                return Section::make($m->label)->compact()
                    ->afterHeader([Text::make($wo ? 'Sibuk' : 'Idle')->badge()->color($wo ? 'info' : 'gray')])
                    ->schema([
                        TextEntry::make("now{$m->id}")->label('Sekarang')
                            ->state($wo ? "{$wo->vehicle->code} · {$wo->complaint}" : 'Idle')
                            ->belowContent($wo ? "{$wo->number} · sejak {$wo->in_at->translatedFormat('j M H:i')}"
                                .($wo->mechanics->count() > 1 ? ' · bersama '.$wo->mechanics->reject(fn ($x) => $x->is($m))->pluck('name')->implode(', ') : '') : null)
                            ->url($wo ? WorkOrderResource::getUrl('view', ['record' => $wo]) : null),
                        TextEntry::make("occ{$m->id}")->label('Okupansi periode')->state($pct($occupancy[$m->id] ?? 0)),
                    ]);
            })->all()),
            Section::make('Log kerja')->description('Jasa per mekanik dari work order yang sudah keluar. Bagian = fee × bagian mekanik '
                .(WorkOrder::MECHANIC_SHARE * 100).'% ÷ jumlah mekanik.')->schema([EmbeddedTable::make()]),
        ]);
    }

    protected function getHeaderActions(): array
    {
        return [
            Action::make('assign')->label('Tugaskan mekanik')->icon(Heroicon::OutlinedUserPlus)
                ->schema([
                    Select::make('work_order_id')->label('Kendaraan di bengkel')->required()
                        ->options(fn () => $this->open()->mapWithKeys(fn (WorkOrder $wo) => [$wo->id => "{$wo->vehicle->code} · {$wo->number}"
                            .($wo->mechanics->isEmpty() ? ' · menunggu' : ' · '.$wo->mechanics->pluck('name')->implode(', '))])),
                    Select::make('mechanics')->label('Mekanik')->multiple()->required()
                        ->options(fn () => Contact::role('mechanic')->orderBy('code')->get()->mapWithKeys(fn (Contact $c) => [$c->id => $c->label])),
                ])
                ->action(function (array $data) {
                    $wo = $this->open()->firstWhere('id', $data['work_order_id']);
                    $wo->mechanics()->syncWithoutDetaching($data['mechanics']);
                    Notification::make()->success()->title("Mekanik ditugaskan ke {$wo->vehicle->code}.")->send();
                    $this->redirect(static::getUrl());
                }),
            Action::make('new')->label('Kendaraan masuk')->icon(Heroicon::OutlinedPlus)->url(WorkOrderResource::getUrl('create')),
        ];
    }

    public function table(Table $table): Table
    {
        $periods = Period::where('company_id', $this->tenantId())->orderByDesc('starts_on')->get();

        return $table
            ->query(LineMechanic::query()
                ->whereHas('line.workOrder', fn ($q) => $q->where('company_id', $this->tenantId())->whereNotNull('date'))
                ->with('contact', 'line.item', 'line.mechanics', 'line.workOrder.vehicle'))
            ->defaultSort(fn (Builder $query) => $query->orderByDesc(WorkOrder::select('date')
                ->join('workshop_work_order_lines as l', 'l.work_order_id', '=', 'workshop_work_orders.id')
                ->whereColumn('l.id', 'workshop_line_mechanics.line_id')))
            ->columns([
                TextColumn::make('line.workOrder.date')->label('Tanggal')->date('j M Y'),
                TextColumn::make('contact.name')->label('Mekanik'),
                TextColumn::make('line.workOrder.number')->label('WO')->color('primary')
                    ->url(fn (LineMechanic $record) => WorkOrderResource::getUrl('view', ['record' => $record->line->work_order_id])),
                TextColumn::make('line.workOrder.vehicle.code')->label('Kendaraan'),
                TextColumn::make('line.item.label')->label('Jasa'),
                TextColumn::make('with')->label('Bersama')->placeholder('–')
                    ->state(fn (LineMechanic $record) => $record->line->mechanics->where('id', '!=', $record->contact_id)->pluck('name')->implode(', ')),
                TextColumn::make('line.amount')->label('Fee jasa')->money('IDR', locale: 'id')->alignEnd(),
                TextColumn::make('mine')->label('Bagian')->money('IDR', locale: 'id')->alignEnd()
                    ->state(fn (LineMechanic $record) => $record->line->amount * $record->share * WorkOrder::MECHANIC_SHARE),
            ])
            ->filters([
                SelectFilter::make('contact_id')->label('Mekanik')
                    ->options(Contact::role('mechanic')->orderBy('code')->get()->mapWithKeys(fn (Contact $c) => [$c->id => $c->label])),
                SelectFilter::make('period')->label('Periode')->options($periods->pluck('name', 'id'))
                    ->default(Commissions::defaultPeriod($this->tenantId())?->id)
                    ->query(function (Builder $query, array $data) use ($periods) {
                        $p = $periods->firstWhere('id', $data['value']);

                        return $p ? $query->whereHas('line.workOrder', fn ($q) => $q->whereBetween('date', [$p->starts_on->toDateString(), $p->ends_on->toDateString()])) : $query;
                    }),
            ], layout: FiltersLayout::AboveContent)
            ->deferFilters(false);
    }
}
