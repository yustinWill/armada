<?php

namespace App\Filament\App\Resources\Hauling\FuelClaims\Pages;

use App\Filament\App\Resources\Hauling\FuelClaims\FuelClaimResource;
use App\Models\Hauling\FuelClaim;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;
use Filament\Schemas\Components\Tabs\Tab;
use Illuminate\Database\Eloquent\Builder;

class ManageFuelClaims extends ManageRecords
{
    protected static string $resource = FuelClaimResource::class;

    protected function getHeaderActions(): array
    {
        return [
            CreateAction::make()->label('Klaim baru')->modalWidth('4xl')
                ->using(fn (array $data) => FuelClaimResource::save($data)),
        ];
    }

    public function getTabs(): array
    {
        return collect(['pending' => 'warning', 'approved' => null, 'deducted' => null])
            ->mapWithKeys(fn ($color, $status) => [$status => Tab::make(FuelClaim::STATUSES[$status])
                ->modifyQueryUsing(fn (Builder $query) => $query->where('status', $status))
                ->badge($color ? fn () => FuelClaim::where('status', $status)->count() : null)->badgeColor($color)])
            ->put('all', Tab::make('Semua'))->all();
    }

    public function getDefaultActiveTab(): string|int|null
    {
        return 'pending';
    }
}
