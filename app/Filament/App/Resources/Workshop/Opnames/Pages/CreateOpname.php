<?php

namespace App\Filament\App\Resources\Workshop\Opnames\Pages;

use App\Filament\App\Resources\Workshop\Opnames\OpnameResource;
use App\Models\Workshop\Opname;
use App\Services\Numbers;
use Filament\Facades\Filament;
use Filament\Notifications\Notification;
use Filament\Resources\Pages\CreateRecord;
use Filament\Support\Exceptions\Halt;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Arr;

/** Saving posts at once: only the counted lines are kept, each difference becomes a stock adjustment. */
class CreateOpname extends CreateRecord
{
    protected static string $resource = OpnameResource::class;

    protected static bool $canCreateAnother = false;

    protected function handleRecordCreation(array $data): Model
    {
        $counts = collect($data['counts'])->filter(fn ($c) => filled($c['counted']));
        if ($counts->isEmpty()) {
            Notification::make()->danger()->title('Isi hitung fisik minimal satu barang.')->send();
            throw new Halt;
        }
        $data['number'] = Numbers::next(Opname::class, Filament::getTenant()->id, 'OP', $data['date']);
        $opname = parent::handleRecordCreation(Arr::except($data, 'counts'));
        foreach ($counts as $c) {
            $opname->lines()->create(['item_id' => $c['item_id'], 'counted_qty' => $c['counted'], 'system_qty' => 0, 'diff' => 0]);
        }
        $opname->post();

        return $opname;
    }

    protected function getRedirectUrl(): string
    {
        return $this->getResource()::getUrl('view', ['record' => $this->record]);
    }
}
