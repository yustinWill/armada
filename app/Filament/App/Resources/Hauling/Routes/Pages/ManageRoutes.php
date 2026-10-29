<?php

namespace App\Filament\App\Resources\Hauling\Routes\Pages;

use App\Filament\App\Resources\Hauling\Routes\RouteResource;
use App\Services\Hauling\FuelStandards;
use Filament\Actions\Action;
use Filament\Actions\CreateAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\DatePicker;
use Filament\Notifications\Notification;
use Filament\Resources\Pages\ManageRecords;
use Filament\Support\Icons\Heroicon;

class ManageRoutes extends ManageRecords
{
    protected static string $resource = RouteResource::class;

    protected function getHeaderActions(): array
    {
        return [
            Action::make('calibrate')->label('Kalibrasi standar solar')->icon(Heroicon::AdjustmentsHorizontal)->color('gray')
                ->modalDescription('Standar solar tiap rute diganti dengan rata-rata pemakaian nyata per ritase pada rentang ini. Surat tugas yang sudah terbit tetap memakai standar lamanya.')
                ->schema([
                    DatePicker::make('from')->label('Dari')->required()->default(now()->subDays(60)),
                    DatePicker::make('to')->label('Sampai')->required()->default(now()),
                ])
                ->action(function (array $data) {
                    $changes = FuelStandards::calibrate(Filament::getTenant()->id, $data['from'], $data['to']);
                    Notification::make()->success()->title($changes ? 'Standar solar diperbarui' : 'Tidak ada klaim solar pada rentang itu')
                        ->body(collect($changes)->map(fn ($c, $code) => "{$code}: ".(float) $c['old'].' → '.(float) $c['new']." L ({$c['trips']} ritase)")->implode('<br>'))
                        ->send();
                }),
            CreateAction::make()->label('Tambah rute')->modalWidth('4xl'),
        ];
    }
}
