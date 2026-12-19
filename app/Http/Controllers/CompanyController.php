<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Hauling\Truck;
use App\Models\Period;
use App\Models\Workshop\Vehicle;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Perusahaan: the owner adds a company (a second Hauling, Bengkel or Kantin) and renames it; the code and kind never change. */
class CompanyController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()->is_owner, 403, 'Hanya pemilik yang mengatur perusahaan.');
        $periods = Period::withoutGlobalScopes()->orderBy('starts_on')->get();
        $users = DB::table('company_user')->selectRaw('company_id, count(*) n')->groupBy('company_id')->pluck('n', 'company_id');

        return Inertia::render('companies/index', [
            'companies' => Company::listed()->get()->map(function (Company $c) use ($periods, $users) {
                $own = $periods->where('company_id', $c->id);

                return $c->only('id', 'code', 'name', 'short', 'kind') + ['kindLabel' => Company::KINDS[$c->kind] ?? $c->kind,
                    'periods' => $own->count(), 'first' => $own->first()?->name, 'last' => $own->last()?->name, 'users' => (int) ($users[$c->id] ?? 0)];
            }),
            'kinds' => collect(Company::KINDS)->map(fn ($label, $value) => compact('value', 'label'))->values(),
            'periodCodes' => $periods->unique('code')->sortByDesc('starts_on')->map(fn (Period $p) => ['value' => $p->code, 'label' => \App\Services\Owner\Figures::label($p)])->values(),
        ]);
    }

    public function store(Request $request)
    {
        abort_unless($request->user()->is_owner, 403, 'Hanya pemilik yang mengatur perusahaan.');
        $data = $request->validate([
            'code' => ['required', 'regex:/^[A-Z0-9]{2,8}$/', Rule::unique('companies', 'code')],
            'name' => ['required', 'string', 'max:100'],
            'short' => ['required', 'string', 'max:20'],
            'kind' => ['required', Rule::in(array_keys(Company::KINDS))],
            'start_period' => ['required', Rule::exists('periods', 'code')],
        ], ['code.regex' => 'Kode hanya huruf besar dan angka, 2–8 karakter.'], ['code' => 'kode', 'name' => 'nama', 'short' => 'singkatan', 'kind' => 'jenis', 'start_period' => 'periode mulai']);

        DB::transaction(function () use ($data) {
            $company = Company::create(collect($data)->except('start_period')->all());
            $from = Period::withoutGlobalScopes()->where('code', $data['start_period'])->min('starts_on');
            Period::withoutGlobalScopes()->where('starts_on', '>=', $from)->orderBy('starts_on')->get()->unique('code')->each(
                fn (Period $p) => Period::create($p->only('code', 'name', 'starts_on', 'ends_on') + ['company_id' => $company->id]));
            if ($company->kind === Company::WORKSHOP) { // what Truck::booted does for trucks made later
                Truck::withoutGlobalScopes()->get()->each(fn (Truck $t) => Vehicle::withoutGlobalScopes()->create(
                    ['company_id' => $company->id, 'code' => $t->code, 'type' => 'internal', 'contact_id' => $t->partner_id]));
            }
        });

        return back()->with('success', "Perusahaan {$data['name']} dibuat.");
    }

    public function update(Request $request, Company $company)
    {
        abort_unless($request->user()->is_owner, 403, 'Hanya pemilik yang mengatur perusahaan.');
        $company->update($request->validate(['name' => ['required', 'string', 'max:100'], 'short' => ['required', 'string', 'max:20']], [], ['name' => 'nama', 'short' => 'singkatan']));

        return back()->with('success', "Perusahaan {$company->name} tersimpan.");
    }
}
