<?php

namespace App\Filament\App\Resources\Hauling;

use App\Models\Period;
use App\Services\Hauling\Periods;
use Closure;
use Filament\Actions\Action;
use Filament\Forms\Components\Select;
use Filament\Notifications\Notification;
use Filament\Support\Icons\Heroicon;

/** "Buat … periode": pick a period, run $generate(Period) -> how many documents were made. */
class PeriodAction
{
    public static function make(string $label, string $noun, Closure $generate): Action
    {
        return Action::make('generate')->label($label)->icon(Heroicon::Sparkles)
            ->schema([Select::make('period_id')->label('Periode')->options(fn () => Periods::options())->default(fn () => Periods::current()?->id)->required()])
            ->modalDescription("Dibuat dari ritase selesai yang belum masuk {$noun}. Yang sudah dibuat tidak diubah.")
            ->action(function (array $data) use ($generate, $noun) {
                $made = $generate(Period::findOrFail($data['period_id']));
                Notification::make()->title($made ? "{$made} {$noun} dibuat." : "Tidak ada {$noun} baru: semua ritase periode itu sudah masuk.")
                    ->{$made ? 'success' : 'warning'}()->send();
            });
    }
}
