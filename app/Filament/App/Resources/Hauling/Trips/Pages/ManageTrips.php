<?php

namespace App\Filament\App\Resources\Hauling\Trips\Pages;

use App\Filament\App\Resources\Hauling\Trips\TripResource;
use App\Models\Hauling\Trip;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;
use Filament\Schemas\Components\Tabs\Tab;
use Illuminate\Database\Eloquent\Builder;

class ManageTrips extends ManageRecords
{
    protected static string $resource = TripResource::class;

    protected function getHeaderActions(): array
    {
        return [
            CreateAction::make()->label('Buat surat tugas')->modalWidth('4xl')
                ->using(fn (array $data) => Trip::issue($data))
                ->successRedirectUrl(fn (Trip $record) => TripResource::getUrl('print', ['record' => $record])),
        ];
    }

    public function getTabs(): array
    {
        return [
            'open' => Tab::make('Berangkat')->modifyQueryUsing(fn (Builder $query) => $query->where('status', 'open'))
                ->badge(fn () => Trip::where('status', 'open')->count())->badgeColor('warning'),
            'done' => Tab::make('Selesai')->modifyQueryUsing(fn (Builder $query) => $query->where('status', 'done')),
            'all' => Tab::make('Semua'),
        ];
    }

    public function getDefaultActiveTab(): string|int|null
    {
        return 'open';
    }
}
