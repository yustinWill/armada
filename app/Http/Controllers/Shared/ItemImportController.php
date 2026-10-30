<?php

namespace App\Http\Controllers\Shared;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Services\ItemImport;
use App\Support\Spreadsheet;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use InvalidArgumentException;

/**
 * Impor Barang & Stok: download the template (the current items), upload it back, see every row checked, then apply.
 * The browser keeps the file and sends it twice (check, then apply); the server checks it again before writing.
 */
class ItemImportController extends Controller
{
    public function index()
    {
        return Inertia::render('shared/items/import', ['date' => today()->toDateString(), 'columns' => array_values(ItemImport::COLUMNS), 'result' => null]);
    }

    public function template(Company $company)
    {
        return response(Spreadsheet::write('Barang', ItemImport::template()), 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => "attachment; filename=\"barang-{$company->code}-".today()->format('Ymd').'.xlsx"',
        ]);
    }

    public function store(Request $request, Company $company)
    {
        $data = $request->validate([
            'file' => ['required', 'file', 'extensions:xlsx,csv', 'max:5120'],
            'date' => ['required', 'date', 'before_or_equal:today'],
            'apply' => ['boolean'],
        ], ['file.extensions' => 'Pilih berkas Excel (.xlsx) atau CSV.'], ['file' => 'berkas', 'date' => 'tanggal hitung']);
        $file = $request->file('file');
        try {
            $sheet = Spreadsheet::read($file->getRealPath(), $file->getClientOriginalExtension());
        } catch (InvalidArgumentException $e) {
            throw ValidationException::withMessages(['file' => $e->getMessage()]);
        }
        $date = substr($data['date'], 0, 10);
        $checked = ItemImport::check($company, $sheet, $date);

        if ($request->boolean('apply') && ! $checked['errors'] && $checked['rows']) {
            [$created, $updated, $moved] = ItemImport::apply($company, $checked, $date, 'Impor '.$file->getClientOriginalName());

            return to_route('shared.items.index', ['company' => $company->code])->with('success', "Impor selesai: {$created} barang baru, {$updated} diubah, {$moved} stok disesuaikan per ".Carbon::parse($date)->translatedFormat('j M Y').'.');
        }

        return Inertia::render('shared/items/import', [
            'date' => $date, 'columns' => array_values(ItemImport::COLUMNS),
            'result' => $checked + ['file' => $file->getClientOriginalName()],
        ]);
    }
}
