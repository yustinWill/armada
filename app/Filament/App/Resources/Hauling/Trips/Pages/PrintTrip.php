<?php

namespace App\Filament\App\Resources\Hauling\Trips\Pages;

use App\Filament\App\Resources\Hauling\Trips\TripResource;
use Filament\Resources\Pages\Concerns\InteractsWithRecord;
use Filament\Resources\Pages\Page;

/** The printable Surat Tugas (A5): the sidebar and top bar are hidden when printing. */
class PrintTrip extends Page
{
    use InteractsWithRecord;

    protected static string $resource = TripResource::class;

    protected string $view = 'filament.hauling.print-trip';

    protected static ?string $title = 'Cetak surat tugas';

    public function mount(int|string $record): void
    {
        $this->record = $this->resolveRecord($record)->load('truck.partner', 'driver', 'route.origin', 'route.destination', 'customer');
    }
}
