<?php

namespace App\Models;

use App\Casts\Day;
use App\Support\BusinessTime;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A company: its code is the {company} in every page's URL, its kind (HL hauling, WS bengkel, KT kantin) decides which pages,
 * menus and figures it has. The first company of each kind has the kind as its code; a second one (H2, W2…) has its own code.
 */
#[Unguarded]
class Company extends Model
{
    public const HAULING = 'HL';

    public const WORKSHOP = 'WS';

    public const KANTIN = 'KT';

    /** The kinds, in the order companies are listed (switcher, owner pages). */
    public const KINDS = [self::HAULING => 'Hauling', self::WORKSHOP => 'Bengkel', self::KANTIN => 'Kantin'];

    /** Every company of a kind, oldest first. */
    public static function ofKind(string $kind)
    {
        return static::where('kind', $kind)->orderBy('id');
    }

    /** Every company, kind by kind (HL, WS, KT), oldest first within a kind. */
    public static function listed()
    {
        return static::orderByRaw("case kind when 'HL' then 0 when 'WS' then 1 else 2 end")->orderBy('id');
    }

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
        // the first company of a kind is named by it (HL, WS, KT): it needs no kind spelled out
        static::creating(fn (self $c) => $c->kind ??= array_key_exists($c->code, self::KINDS) ? $c->code : null);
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
