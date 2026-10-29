<?php

namespace App\Models;

use Filament\Models\Contracts\HasName;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/** HL hauling, WS workshop (Bengkel WSTA), KT kantin. The tenant of the /app panel. */
#[Unguarded]
class Company extends Model implements HasName
{
    public const HAULING = 'HL';

    public const WORKSHOP = 'WS';

    public const KANTIN = 'KT';

    /** Container key of the company in the URL of the current request (bound by UseCompany). */
    public const CURRENT = 'company.current';

    public function getFilamentName(): string
    {
        return $this->name;
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class);
    }

    public function periods(): HasMany
    {
        return $this->hasMany(Period::class);
    }

    /** The period that contains $date (today by default). */
    public function periodOn($date = null): ?Period
    {
        $date = $date ? Carbon::parse($date)->toDateString() : now()->toDateString();

        return $this->periods()->where('starts_on', '<=', $date)->where('ends_on', '>=', $date)->first();
    }
}
