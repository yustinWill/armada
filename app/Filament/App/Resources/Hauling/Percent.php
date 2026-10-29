<?php

namespace App\Filament\App\Resources\Hauling;

use Filament\Forms\Components\TextInput;

/** A fraction column (0.2) edited as a percentage (20 %). */
class Percent
{
    public static function make(string $name, string $label): TextInput
    {
        return TextInput::make($name)->label($label)->numeric()->suffix('%')->minValue(0)->maxValue(100)->required()
            ->formatStateUsing(fn ($state) => $state === null ? null : round($state * 100, 2))
            ->dehydrateStateUsing(fn ($state) => $state / 100);
    }
}
