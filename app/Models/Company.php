<?php

namespace App\Models;

use App\Casts\Day;
use App\Support\BusinessTime;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/** HL hauling, WS workshop (Bengkel WSTA), KT kantin; the {company} in every page's URL. */
#[Unguarded]
class Company extends Model
{
    public const HAULING = 'HL';

    public const WORKSHOP = 'WS';

    public const KANTIN = 'KT';

    /** The kind each code stands for, for grouping (the company switcher). A second company of a kind needs a kind column instead. */
    public const KINDS = [self::HAULING => 'Hauling', self::WORKSHOP => 'Bengkel', self::KANTIN => 'Kantin'];

    /** Container key of the company in the URL of the current request (bound by UseCompany). */
    public const CURRENT = 'company.current';

    protected function casts(): array
    {
        return ['locked_until' => Day::class];
    }

    /** One query per company per request (or command) for LockedByDate's check on every save; a saved company drops it. */
    public static function cached(?int $id): ?self
    {
        if (! $id) {
            return null;
        }
        $all = app()->bound('companies.cached') ? app('companies.cached') : app()->instance('companies.cached', new \ArrayObject);

        return $all[$id] ??= static::find($id);
    }

    protected static function booted(): void
    {
        static::saved(fn () => app()->forgetInstance('companies.cached'));
    }

    /** Tanggal penguncian: whether $date is on or before it (App\Models\Concerns\LockedByDate). */
    public function isLocked($date): bool
    {
        return $this->locked_until !== null && Carbon::parse($date)->toDateString() <= $this->locked_until->toDateString();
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
        $date = $date ? Carbon::parse($date)->toDateString() : BusinessTime::today()->toDateString();

        return $this->periods()->where('starts_on', '<=', $date)->where('ends_on', '>=', $date)->first();
    }
}
