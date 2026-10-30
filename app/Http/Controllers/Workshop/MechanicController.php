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
            'mechanics' => TableQuery::paginate(Contact::role('mechanic'), $request, ['code', 'name', 'phone'], ['code', 'name'], 'code', 'asc')
                ->through(fn (Contact $c) => ['id' => $c->id, 'code' => $c->code, 'name' => $c->name, 'phone' => $c->phone, 'busy' => $busy[$c->id] ?? null, 'active' => $c->active]),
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
        ], [], ['code' => 'kode', 'name' => 'nama', 'phone' => 'no. HP', 'active' => 'aktif']);
    }

    public function store(Request $request)
    {
        $mechanic = Contact::create($this->validated($request) + ['is_mechanic' => true]);

        return back()->with('success', "Mekanik {$mechanic->name} ditambahkan.");
    }

    public function update(Request $request, Company $company, Contact $mechanic)
    {
        abort_unless($mechanic->is_mechanic, 404);
        $mechanic->update($this->validated($request, $mechanic));

        return back()->with('success', "Mekanik {$mechanic->name} disimpan.");
    }
}
