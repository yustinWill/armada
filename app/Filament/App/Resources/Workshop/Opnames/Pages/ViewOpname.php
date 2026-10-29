<?php

namespace App\Filament\App\Resources\Workshop\Opnames\Pages;

use App\Filament\App\Resources\Workshop\Opnames\OpnameResource;
use Filament\Resources\Pages\ViewRecord;
use Illuminate\Database\Eloquent\Model;

class ViewOpname extends ViewRecord
{
    protected static string $resource = OpnameResource::class;

    protected function resolveRecord(int|string $key): Model
    {
        return parent::resolveRecord($key)->load('lines.item');
    }
}
