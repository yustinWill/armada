<?php

namespace App\Http\Controllers\Workshop;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Vehicles the workshop serves. Internal = Armada Hauling trucks (own, or a partner's with the partner as owner). */
class VehicleController extends Controller
{
    public function index(Request $request)
    {
        $type = array_key_exists((string) $request->query('type'), Vehicle::TYPES) ? $request->query('type') : null;
        $query = Vehicle::with('owner')->withCount('workOrders')->withSum('workOrders as spend', 'total')
            ->withExists(['workOrders as in_workshop' => fn ($q) => $q->whereNull('out_at')])
            ->when($type, fn ($q) => $q->where('type', $type));

        return Inertia::render('workshop/vehicles/index', [
            'vehicles' => TableQuery::paginate($query, $request, ['code', 'owner.name', 'owner.code'], ['code', 'work_orders_count', 'spend'], 'code', 'asc')
                ->through(fn (Vehicle $v) => [
                    'id' => $v->id, 'code' => $v->code, 'type' => $v->type, 'contactId' => $v->contact_id, 'note' => $v->note,
                    'billTo' => $v->owner?->label ?? Vehicle::HAULING,
                    'billing' => $v->type === 'internal' ? WorkOrder::BILLINGS[$v->isPartnerTruck() ? 'partner' : 'hauling'] : null,
                    'inWorkshop' => (bool) $v->in_workshop, 'workOrders' => $v->work_orders_count, 'spend' => (float) $v->spend,
                ]),
            'filters' => ['type' => $type, 'q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir')],
            'options' => self::ownerOptions(),
        ]);
    }

    /** What the vehicle form (also the quick-add in the work order form) picks the owner from. */
    public static function ownerOptions(): array
    {
        $role = fn (string $role) => Contact::role($role)->orderBy('code')->get()->map(fn (Contact $c) => ['value' => $c->id, 'label' => $c->label]);

        return ['types' => Vehicle::TYPES, 'partners' => $role('partner'), 'customers' => $role('customer')];
    }

    private function validated(Request $request, Company $company, ?Vehicle $vehicle = null): array
    {
        $request->merge(['code' => Vehicle::plate($request->input('code'))]);

        return $request->validate([
            'code' => ['required', 'string', 'max:20', Rule::unique('workshop_vehicles', 'code')->where('company_id', $company->id)->ignore($vehicle)],
            'type' => ['required', Rule::in(array_keys(Vehicle::TYPES))],
            'contact_id' => ['nullable', 'required_unless:type,internal',
                Rule::exists('contacts', 'id')->where($request->input('type') === 'internal' ? 'is_partner' : 'is_customer', true)],
            'note' => ['nullable', 'string', 'max:255'],
        ], ['contact_id.required_unless' => 'Pilih pelanggan pemilik kendaraan ini.'], ['code' => 'kode / plat', 'type' => 'jenis', 'contact_id' => 'pemilik', 'note' => 'catatan']);
    }

    public function store(Request $request, Company $company)
    {
        $vehicle = Vehicle::create($this->validated($request, $company));

        return back()->with('success', "Kendaraan {$vehicle->code} ditambahkan.");
    }

    public function update(Request $request, Company $company, Vehicle $vehicle)
    {
        $vehicle->update($this->validated($request, $company, $vehicle));

        return back()->with('success', "Kendaraan {$vehicle->code} disimpan.");
    }
}
