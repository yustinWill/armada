<?php

namespace App\Http\Controllers\Workshop;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Workshop\WorkOrder;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Mechanics are contacts with is_mechanic; they never log in. The admin logs their work through work orders. */
class MechanicController extends Controller
{
    public function index(Request $request)
    {
        $busy = [];
        foreach (WorkOrder::open()->with('vehicle', 'mechanics')->get() as $wo) {
            foreach ($wo->mechanics as $m) {
                $busy[$m->id] = $wo->vehicle->code;
            }
        }

        return Inertia::render('workshop/mechanics/index', [
            // every mechanic (contacts are shared), each with the Bengkel(s) they work in: the only place to set them
            'mechanics' => TableQuery::paginate(Contact::role('mechanic')->with('bengkels'), $request, ['code', 'name', 'phone'], ['code', 'name'], 'code', 'asc')
                ->through(fn (Contact $c) => ['id' => $c->id, 'code' => $c->code, 'name' => $c->name, 'phone' => $c->phone, 'busy' => $busy[$c->id] ?? null, 'active' => $c->active,
                    'bengkels' => $c->bengkels->sortBy('id')->pluck('id')->values()]),
            'here' => $request->route('company')->id, // a new mechanic works here unless unticked
            'bengkels' => Company::ofKind(Company::WORKSHOP)->get()->map(fn (Company $c) => ['value' => $c->id, 'label' => "[{$c->code}] {$c->name}"]),
            'filters' => ['q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir')],
            'nextCode' => sprintf('M-%02d', Contact::role('mechanic')->count() + 1),
        ]);
    }

    private function validated(Request $request, ?Contact $mechanic = null): array
    {
        return $request->validate([
            'code' => ['required', 'string', 'max:20', Rule::unique('contacts', 'code')->ignore($mechanic)],
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'active' => ['boolean'],
            'bengkels' => ['required', 'array', 'min:1'],
            'bengkels.*' => ['integer', Rule::exists('companies', 'id')->where('kind', Company::WORKSHOP)],
        ], ['bengkels.required' => 'Pilih minimal satu bengkel.', 'bengkels.min' => 'Pilih minimal satu bengkel.'],
            ['code' => 'kode', 'name' => 'nama', 'phone' => 'no. HP', 'active' => 'aktif', 'bengkels' => 'bengkel']);
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $mechanic = Contact::create(collect($data)->except('bengkels')->all() + ['is_mechanic' => true]);
        $mechanic->bengkels()->sync($data['bengkels']);

        return back()->with('success', "Mekanik {$mechanic->name} ditambahkan.");
    }

    public function update(Request $request, Company $company, Contact $mechanic)
    {
        abort_unless($mechanic->is_mechanic, 404);
        $data = $this->validated($request, $mechanic);
        $mechanic->update(collect($data)->except('bengkels')->all());
        $mechanic->bengkels()->sync($data['bengkels']);

        return back()->with('success', "Mekanik {$mechanic->name} disimpan.");
    }
}
