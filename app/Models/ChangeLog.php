<?php

namespace App\Models;

use App\Support\BusinessTime;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Auth;

/**
 * Riwayat perubahan: every create, change and delete a signed-in user makes on an App\Models record (AppServiceProvider
 * listens to all of them). Imports, seeders and the scheduler run without a user and aren't logged. Hidden attributes
 * (password, remember_token) never go in. Rows that only follow from another record (SKIP) are left out: their
 * document's own row says what changed. A bulk query update or delete fires no model event and isn't logged.
 */
#[Unguarded]
class ChangeLog extends Model
{
    public const UPDATED_AT = null;

    public const ACTIONS = ['created' => 'Tambah', 'updated' => 'Ubah', 'deleted' => 'Hapus'];

    /** What each record is, by its class under App\Models (Riwayat Perubahan, the Hauling Aktivitas). */
    public const TYPES = [
        'Kantin\\Sale' => 'Penjualan kantin', 'Purchase' => 'Pembelian', 'PurchasePayment' => 'Bayar pemasok', 'Deduction' => 'Potongan',
        'Item' => 'Barang', 'Contact' => 'Kontak', 'Period' => 'Periode', 'Company' => 'Perusahaan', 'User' => 'Pengguna', 'Attachment' => 'Lampiran',
        'Workshop\\WorkOrder' => 'Work order', 'Workshop\\Receipt' => 'Terima bayar bengkel', 'Workshop\\Opname' => 'Stok opname',
        'Workshop\\Commission' => 'Komisi mekanik', 'Workshop\\Vehicle' => 'Kendaraan', 'Hauling\\Trip' => 'Surat tugas',
        'Hauling\\FuelClaim' => 'Klaim solar', 'Hauling\\Expense' => 'Biaya lain', 'Hauling\\Invoice' => 'Tagihan pelanggan',
        'Hauling\\InvoicePayment' => 'Bayar tagihan', 'Hauling\\Slip' => 'Slip sopir', 'Hauling\\Settlement' => 'Settlement mitra',
        'Hauling\\Truck' => 'Truk', 'Hauling\\TankCheck' => 'Cek tangki', 'Hauling\\Route' => 'Rute', 'Hauling\\Rate' => 'Tarif',
        'Hauling\\Wage' => 'Upah', 'Hauling\\Place' => 'Pit & pelabuhan', 'Hauling\\Setting' => 'Pengaturan hauling',
        'Shared\\PaySlip' => 'Gaji karyawan', 'Shared\\OperatingCost' => 'Biaya operasional', 'Shared\\Employee' => 'Karyawan',
    ];

    private const SKIP = [
        self::class, StockMovement::class, ImportRef::class, Kantin\DayTotal::class, Kantin\SaleLine::class, PurchaseLine::class,
        Workshop\WorkOrderLine::class, Workshop\LineMechanic::class, Workshop\OpnameLine::class, Workshop\MechanicRecap::class,
    ];

    protected function casts(): array
    {
        return ['changes' => 'array', 'created_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public static function record(string $action, Model $model): void
    {
        if (! Auth::id() || ! str_starts_with($model::class, 'App\\Models\\') || in_array($model::class, self::SKIP, true)) {
            return;
        }
        $hidden = array_flip([...$model->getHidden(), 'created_at', 'updated_at']);
        $changes = $action === 'updated'
            ? collect(array_diff_key($model->getChanges(), $hidden))->map(fn ($after, $key) => [$model->getRawOriginal($key), $after])->all()
            : array_diff_key($action === 'deleted' ? $model->getRawOriginal() : $model->getAttributes(), $hidden);
        if (! $changes) {
            return;
        }
        $company = $model->getAttribute('company_id') ?? (app()->bound(Company::CURRENT) ? app(Company::CURRENT)->id : null);
        static::create([
            'company_id' => $model instanceof Company ? $model->getKey() : $company,
            'user_id' => Auth::id(), 'action' => $action, 'subject_type' => $model::class, 'subject_id' => $model->getKey(),
            'label' => $model->getAttribute('number') ?? $model->getAttribute('code') ?? $model->getAttribute('name') ?? $model->getAttribute('plate'),
            'changes' => $changes,
        ]);
    }

    /**
     * Riwayat perubahan of some records as a detail page shows it: who, when, what was done, and per field
     * "Label: before → after" for the fields given ([column => [label, unit]]; unit '%' = a fraction shown ×100,
     * 'Rp', 'L', 'km', or '' for text). A change touching none of those fields is left out.
     */
    public static function history(string $type, array|int $ids, array $fields, int $limit = 30): array
    {
        $num = fn ($v, $d) => $d ? rtrim(rtrim(number_format((float) $v, $d, ',', '.'), '0'), ',') : number_format((float) $v, 0, ',', '.');
        $show = fn ($v, string $unit) => $v === null || $v === '' ? '–' : match ($unit) {
            '%' => $num($v * 100, 2).'%', 'Rp' => 'Rp '.$num($v, 0), 'L', 'km' => $num($v, 2).' '.$unit, default => (string) $v,
        };

        $rows = [];
        foreach (static::with('user')->where('subject_type', $type)->whereIn('subject_id', (array) $ids)->latest('id')->limit($limit)->get() as $l) {
            $changes = [];
            if ($l->action === 'updated') {
                // getAttribute: inside this class $l->changes is Eloquent's own protected $changes (unsaved edits), not the column
                foreach (array_intersect_key($l->getAttribute('changes') ?? [], $fields) as $k => [$before, $after]) {
                    $changes[] = $fields[$k][0].': '.$show($before, $fields[$k][1]).' → '.$show($after, $fields[$k][1]);
                }
                if (! $changes) {
                    continue;
                }
            }
            $rows[] = ['id' => $l->id, 'at' => BusinessTime::iso($l->created_at), 'by' => $l->user?->name, 'action' => self::ACTIONS[$l->action] ?? $l->action, 'label' => $l->label, 'changes' => $changes];
        }

        return $rows;
    }
}
