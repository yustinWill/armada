<?php

namespace App\Filament\App\Resources\Hauling;

use App\Models\Contact;
use App\Models\Hauling\Route;
use App\Models\Hauling\Truck;
use Filament\Facades\Filament;
use Filament\Forms\Components\Select;

/** The hauling pickers, each reading "[CODE] Name". */
class Pick
{
    public static function truck(string $name = 'truck_id'): Select
    {
        return Select::make($name)->label('Truk')->searchable()->preload()
            ->options(fn () => Truck::with('partner')->where('company_id', Filament::getTenant()->id)->where('active', true)
                ->orderBy('code')->get()->mapWithKeys(fn (Truck $t) => [$t->id => $t->label]));
    }

    public static function driver(string $name = 'driver_id'): Select
    {
        return self::contact($name, 'Sopir', 'driver');
    }

    public static function customer(string $name = 'customer_id'): Select
    {
        return self::contact($name, 'Pelanggan', 'customer');
    }

    public static function partner(string $name = 'partner_id'): Select
    {
        return self::contact($name, 'Mitra', 'partner');
    }

    public static function route(string $name = 'route_id'): Select
    {
        return Select::make($name)->label('Rute')->searchable()->preload()
            ->options(fn () => Route::with('origin', 'destination')->where('company_id', Filament::getTenant()->id)
                ->orderBy('code')->get()->mapWithKeys(fn (Route $r) => [$r->id => $r->label]));
    }

    private static function contact(string $name, string $label, string $role): Select
    {
        return Select::make($name)->label($label)->searchable()->preload()
            ->options(fn () => Contact::role($role)->orderBy('code')->get()->mapWithKeys(fn (Contact $c) => [$c->id => $c->label]));
    }
}
