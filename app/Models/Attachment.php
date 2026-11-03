<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use App\Support\BusinessTime;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/** A photo or PDF on a document (a surat tugas' Berangkat or Tiba side, …), on the private local disk. */
#[Unguarded]
class Attachment extends Model
{
    use BelongsToCompany;

    /** Validation for an upload: phone photos and PDFs, 10 MB each. */
    public const RULES = ['file', 'mimes:jpg,jpeg,png,webp,heic,pdf', 'max:10240'];

    protected static function booted(): void
    {
        static::deleted(fn (self $a) => Storage::disk('local')->delete($a->path));
    }

    /** @param  UploadedFile[]  $files */
    public static function storeFor(Model $owner, ?string $side, array $files, int $userId): void
    {
        foreach ($files as $file) {
            $owner->morphMany(self::class, 'attachable')->create([
                'company_id' => $owner->company_id, 'side' => $side, 'uploaded_by' => $userId,
                'path' => $file->store("attachments/{$owner->company_id}/{$owner->getTable()}/{$owner->getKey()}", 'local'),
                'name' => $file->getClientOriginalName(), 'mime' => $file->getMimeType() ?? 'application/octet-stream', 'size' => $file->getSize(),
            ]);
        }
    }

    /** What a page shows: name, kind, link. */
    public function row(): array
    {
        return [
            'id' => $this->id, 'name' => $this->name, 'image' => str_starts_with($this->mime, 'image/'), 'size' => $this->size,
            'url' => route('shared.attachments.show', ['attachment' => $this->id]), 'by' => $this->uploader?->name, 'at' => BusinessTime::iso($this->created_at),
        ];
    }

    public function attachable(): MorphTo
    {
        return $this->morphTo();
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
