<?php

namespace App\Http\Controllers\Shared;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\Company;
use Illuminate\Support\Facades\Storage;

/** Photos and PDFs on documents: shown only through the app (the files are on the private disk), scoped to the company. */
class AttachmentController extends Controller
{
    public function show(Company $company, Attachment $attachment)
    {
        return Storage::disk('local')->response($attachment->path, $attachment->name, ['Cache-Control' => 'private, max-age=86400']);
    }

    public function destroy(Company $company, Attachment $attachment)
    {
        $attachment->delete();

        return back()->with('success', "Lampiran {$attachment->name} dihapus.");
    }
}
