<?php

namespace App\Models\Concerns;

use App\Models\Company;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A company-owned row. In the app's pages (company in the URL, see UseCompany) queries are scoped to that company
 * and new rows get its company_id. In Filament's /app panel, Filament does the same through company().
 * Cross-company code (slips netting every company's potong, the owner's figures) uses withoutGlobalScopes().
 */
trait BelongsToCompany
{
    public static function bootBelongsToCompany(): void
    {
        static::addGlobalScope('company', function (Builder $query) {
            if (app()->bound(Company::CURRENT)) {
                $query->where($query->qualifyColumn('company_id'), app(Company::CURRENT)->id);
            }
        });
        static::creating(function ($model) {
            if (! $model->company_id && app()->bound(Company::CURRENT)) {
                $model->company_id = app(Company::CURRENT)->id;
            }
        });
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }
}
