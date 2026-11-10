<?php

namespace App\Models\Concerns;

use App\Models\Company;
use Carbon\CarbonInterface;

/**
 * Tanggal penguncian (Company::locked_until; set by Pemilik or Akuntan on the Periode page): a record dated on or
 * before it can't be added, changed or deleted, nor moved into or out of the locked range. What happens today to
 * an old record stays allowed: paying it or settling it (SETTLING columns). Checked here, on the model, so every
 * save path is covered; a bulk query update or delete skips model events and must check for itself.
 */
trait LockedByDate
{
    /** Columns that record a settlement made now, so they may change on a locked record. */
    private const SETTLING = ['paid_at', 'settled_at', 'settled_by', 'updated_at'];

    public static function bootLockedByDate(): void
    {
        static::saving(function (self $model) {
            if ($model->exists) {
                $changed = array_keys($model->getDirty());
                if ($changed && ! array_diff($changed, self::SETTLING)) {
                    return; // only paid or settled
                }
                $model->refuseIfLocked($model->original());
            }
            $model->refuseIfLocked($model);
        });
        static::deleting(fn (self $model) => $model->refuseIfLocked($model->original()));
    }

    /** The date the lock is compared with; none (a work order still open) = never locked. */
    public function lockDate(): ?CarbonInterface
    {
        return $this->date;
    }

    public function lockCompanyId(): ?int
    {
        return $this->company_id;
    }

    private function original(): static
    {
        return (new static)->setRawAttributes($this->getRawOriginal(), true);
    }

    private function refuseIfLocked(self $model): void
    {
        $company = Company::cached($model->lockCompanyId());
        $date = $model->lockDate();
        if ($company && $date && $company->isLocked($date)) {
            abort(409, sprintf(
                '%s dikunci sampai %s, jadi data bertanggal %s tidak bisa ditambah, diubah atau dihapus. Minta Akuntan atau Pemilik memundurkan tanggal penguncian.',
                $company->name, $company->locked_until->translatedFormat('j M Y'), $date->translatedFormat('j M Y'),
            ));
        }
    }
}
