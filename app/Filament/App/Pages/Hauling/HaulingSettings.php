<?php

namespace App\Filament\App\Pages\Hauling;

use App\Filament\App\Resources\Hauling\Percent;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Hauling\Setting;
use BackedEnum;
use Filament\Facades\Filament;
use Filament\Forms\Components\TextInput;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;

/** Advance %, fuel tolerance and fuel prices. A change applies to Surat Tugas and claims made after it. */
class HaulingSettings extends Page
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $slug = 'pengaturan-hauling';

    protected static ?string $navigationLabel = 'Pengaturan Hauling';

    protected static ?string $title = 'Pengaturan Hauling';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedCog6Tooth;

    protected static string|\UnitEnum|null $navigationGroup = 'Pengaturan';

    protected string $view = 'filament.hauling.settings';

    public ?array $data = [];

    public function mount(): void
    {
        $this->form->fill(Setting::for(Filament::getTenant()->id)->toArray());
    }

    public function form(Schema $schema): Schema
    {
        return $schema->statePath('data')->components([
            Section::make('Sopir & solar')->description('Berlaku untuk surat tugas dan klaim yang dibuat sesudah perubahan.')->columns(2)->schema([
                Percent::make('advance_pct', 'Uang jalan (% dari upah)')->helperText('Dibayar saat berangkat, dipotong di slip.'),
                Percent::make('fuel_tolerance_pct', 'Toleransi solar di atas standar'),
                TextInput::make('fuel_price_port')->label('Harga solar pelabuhan')->numeric()->prefix('Rp')->suffix('/L')->required(),
                TextInput::make('fuel_price_wsta')->label('Harga solar tangki WSTA')->numeric()->prefix('Rp')->suffix('/L')->required(),
            ]),
        ]);
    }

    public function save(): void
    {
        Setting::for(Filament::getTenant()->id)->update($this->form->getState());
        Notification::make()->title('Pengaturan tersimpan')->success()->send();
    }
}
