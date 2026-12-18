<?php

namespace App\Http\Controllers\Workshop;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Workshop\LineMechanic;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Models\Workshop\WorkOrderLine;
use App\Services\Numbers;
use App\Services\WorkshopBilling;
use App\Support\BusinessTime;
use App\Support\Feed;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/**
 * Work orders of Bengkel WSTA: parts and services on one vehicle. Every save re-posts it (WorkOrder::post): once the
 * vehicle is out, parts leave stock at moving-average HPP, a potong job writes its Deduction and a hauling truck's job bills Hauling.
 */
class WorkOrderController extends Controller
{
    public function index(Request $request)
    {
        $tab = in_array($request->query('tab'), ['open', 'done', 'all'], true) ? $request->query('tab') : 'open';
        $payment = array_key_exists((string) $request->query('payment'), WorkOrder::PAYMENTS) ? $request->query('payment') : null;
        $query = WorkOrder::with('vehicle', 'contact', 'mechanics')
            ->when($tab === 'open', fn ($q) => $q->open())->when($tab === 'done', fn ($q) => $q->done())
            ->when($payment, fn ($q) => $q->where('payment', $payment));

        return Inertia::render('workshop/work-orders/index', [
            'workOrders' => TableQuery::paginate($query, $request, ['number', 'complaint', 'vehicle.code', 'contact.name'], ['number', 'in_at', 'date', 'total'], 'in_at')
                ->through(fn (WorkOrder $wo) => [
                    'id' => $wo->id, 'number' => $wo->number, 'inAt' => BusinessTime::iso($wo->in_at), 'out' => $wo->date?->translatedFormat('j M Y'),
                    'vehicle' => $wo->vehicle->code, 'complaint' => $wo->complaint, 'billTo' => $wo->bill_to,
                    'billing' => $wo->billing === 'customer' ? null : WorkOrder::BILLINGS[$wo->billing],
                    'mechanics' => $wo->mechanics->pluck('name'), 'payment' => $wo->payment, 'total' => $wo->total,
                ]),
            'counts' => ['open' => WorkOrder::open()->count(), 'done' => WorkOrder::done()->count()],
            'filters' => ['tab' => $tab, 'payment' => $payment, 'q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir')],
            'payments' => WorkOrder::PAYMENTS,
        ]);
    }

    public function create(Company $company)
    {
        return Inertia::render('workshop/work-orders/form', ['workOrder' => null, 'options' => $this->options($company)]);
    }

    public function edit(Company $company, WorkOrder $workOrder)
    {
        abort_if((bool) $workOrder->source, 409, 'Saldo awal dari Lark tidak bisa diubah.');

        $workOrder->load('mechanics', 'lines.item', 'lines.mechanics');
        [$services, $parts] = $workOrder->lines->partition(fn ($l) => $l->item->kind === 'service');
        $line = fn (WorkOrderLine $l) => ['item_id' => $l->item_id, 'qty' => $l->qty, 'price' => $l->price, 'mechanics' => $l->mechanics->pluck('id')];

        return Inertia::render('workshop/work-orders/form', [
            'workOrder' => [
                'id' => $workOrder->id, 'number' => $workOrder->number, 'vehicle_id' => $workOrder->vehicle_id, 'driver_id' => $workOrder->driver_id,
                'in_at' => BusinessTime::toClient($workOrder->in_at), 'out_at' => BusinessTime::toClient($workOrder->out_at),
                'payment' => $workOrder->payment, 'due_on' => $workOrder->due_on?->toDateString() ?? '', 'contact_id' => $workOrder->contact_id,
                'complaint' => $workOrder->complaint ?? '', 'mechanics' => $workOrder->mechanics->pluck('id'),
                'parts' => $parts->map($line)->values(), 'services' => $services->map($line)->values(),
            ],
            'options' => $this->options($company, $workOrder->mechanics->pluck('id')->merge($workOrder->lines->flatMap->mechanics->pluck('id'))),
        ]);
    }

    /** Everything the form picks from, with the stock, average HPP and sell price it previews per line. */
    /** $keep: mechanics already on the job, offered even after they moved to another Bengkel. */
    private function options(Company $company, iterable $keep = []): array
    {
        $contacts = fn (string ...$roles) => Contact::where(fn ($q) => collect($roles)->each(fn ($r) => $q->orWhere("is_{$r}", true)))
            ->orderBy('code')->get()->map->option();

        return [
            'vehicles' => Vehicle::with('owner')->orderBy('code')->get()->map(fn (Vehicle $v) => [
                'value' => $v->id, 'label' => $v->label, 'code' => $v->code, 'type' => $v->type, 'ownerId' => $v->contact_id, 'partner' => $v->isPartnerTruck(),
                'hauling' => $v->type === 'internal' ? Vehicle::haulingOf($v->code) : null, // who an internal job bills: the truck's own Hauling
            ]),
            'drivers' => $contacts('driver'),
            'billable' => $contacts('customer', 'partner', 'driver', 'staff'),
            'mechanics' => Contact::mechanicsOf($company->id, $keep)->orderBy('code')->get()->map->option(), // this Bengkel's (Mekanik)
            'parts' => Item::where('kind', '!=', 'service')->withSum('movements as on_hand', 'qty')->withSum('movements as stock_value', 'value')
                ->orderBy('name')->get()->map(fn (Item $i) => [
                    'value' => $i->id, 'label' => $i->label, 'price' => $i->sell_price, 'onHand' => (float) $i->on_hand, 'service' => $i->service_item_id,
                    'avgCost' => $i->on_hand > 0 ? round($i->stock_value / $i->on_hand, 2) : $i->buy_price, // Stock::average for every item at once
                ]),
            'services' => Item::where('kind', 'service')->orderBy('name')->get()->map(fn (Item $i) => ['value' => $i->id, 'label' => $i->label, 'price' => $i->sell_price]),
            'payments' => WorkOrder::PAYMENTS,
            'creditDays' => WorkOrder::CREDIT_DAYS,
            'mechanicShare' => WorkOrder::MECHANIC_SHARE,
            ...VehicleController::ownerOptions(),
        ];
    }

    private function validated(Request $request, Company $company): array
    {
        $own = fn (string $table) => Rule::exists($table, 'id')->where('company_id', $company->id);
        $role = fn (string $role) => Rule::exists('contacts', 'id')->where("is_{$role}", true);
        $data = $request->validate([
            'vehicle_id' => ['required', $own('workshop_vehicles')],
            'driver_id' => ['nullable', $role('driver')],
            'in_at' => ['required', 'date'],
            'out_at' => ['nullable', 'date', 'after_or_equal:in_at'],
            'payment' => ['required', Rule::in(array_keys(WorkOrder::PAYMENTS))],
            'due_on' => ['nullable', 'date'],
            'contact_id' => ['nullable', 'required_if:payment,potong', Rule::exists('contacts', 'id')],
            'complaint' => ['nullable', 'string', 'max:255'],
            'mechanics' => ['array'],
            'mechanics.*' => [$role('mechanic')],
            'parts' => ['array'],
            'parts.*.item_id' => ['required', $own('items')->where(fn ($q) => $q->where('kind', '!=', 'service'))],
            'parts.*.qty' => ['required', 'numeric', 'min:0.01'],
            'parts.*.price' => ['required', 'numeric', 'min:0'],
            'services' => ['array'],
            'services.*.item_id' => ['required', $own('items')->where('kind', 'service')],
            'services.*.qty' => ['required', 'numeric', 'min:0.01'],
            'services.*.price' => ['required', 'numeric', 'min:0'],
            'services.*.mechanics' => ['required', 'array', 'min:1'],
            'services.*.mechanics.*' => [$role('mechanic')],
        ], ['contact_id.required_if' => 'Isi siapa yang dipotong untuk pembayaran potong.'], [
            'vehicle_id' => 'kendaraan', 'driver_id' => 'sopir', 'in_at' => 'masuk', 'out_at' => 'keluar', 'payment' => 'pembayaran',
            'due_on' => 'jatuh tempo', 'contact_id' => 'ditagih ke', 'complaint' => 'keluhan',
            'parts.*.item_id' => 'barang', 'parts.*.qty' => 'qty', 'parts.*.price' => 'harga jual',
            'services.*.item_id' => 'jasa', 'services.*.qty' => 'qty', 'services.*.price' => 'fee', 'services.*.mechanics' => 'mekanik',
        ]);
        if (filled($data['out_at'] ?? null) && empty($data['parts']) && empty($data['services'])) {
            throw ValidationException::withMessages(['out_at' => 'Tambahkan barang atau jasa sebelum kendaraan keluar.']);
        }

        // an outside vehicle bills its owner; a blank here must not read as Armada Hauling (WorkOrder::getBillToAttribute)
        $vehicle = Vehicle::find($data['vehicle_id']);
        if ($vehicle->type !== 'internal') {
            $data['contact_id'] ??= $vehicle->contact_id;
            if ($data['payment'] === 'credit' && ! $data['contact_id']) {
                throw ValidationException::withMessages(['contact_id' => 'Isi siapa yang ditagih untuk kendaraan luar.']);
            }
        }

        // the form's times are the viewer's wall clock; kept as UTC instants
        return ['in_at' => BusinessTime::fromClient($data['in_at']), 'out_at' => BusinessTime::fromClient($data['out_at'] ?? null)] + $data;
    }

    /** Header, mechanics and lines (replaced as a whole), then post; WorkshopBilling's refusal rolls it all back. */
    private function save(WorkOrder $wo, array $data): WorkOrder
    {
        return DB::transaction(function () use ($wo, $data) {
            $wo->fill(Arr::except($data, ['mechanics', 'parts', 'services']) + ['out_at' => null, 'due_on' => null])->save();
            $wo->mechanics()->sync($data['mechanics'] ?? []);
            LineMechanic::whereIn('line_id', $wo->lines()->pluck('id'))->delete();
            $wo->lines()->delete();
            foreach ($data['parts'] ?? [] as $l) {
                $wo->lines()->create(Arr::only($l, ['item_id', 'qty', 'price']));
            }
            foreach ($data['services'] ?? [] as $l) {
                $wo->lines()->create(Arr::only($l, ['item_id', 'qty', 'price']))->mechanics()->attach($l['mechanics']);
            }
            $wo->refresh()->post();

            return $wo;
        });
    }

    public function store(Request $request, Company $company)
    {
        $data = $this->validated($request, $company);
        $wo = DB::transaction(fn () => $this->save(new WorkOrder(['number' => Numbers::next(WorkOrder::class, $company->id, 'WO', $data['in_at'])]), $data));
        Feed::workOrderIn($wo);
        $wo->out_at && Feed::workOrderDone($wo);

        return redirect()->route('workshop.work-orders.show', ['company' => $company->code, 'workOrder' => $wo])->with('success', "Work order {$wo->number} dibuat.");
    }

    public function update(Request $request, Company $company, WorkOrder $workOrder)
    {
        abort_if((bool) $workOrder->source, 409, 'Saldo awal dari Lark tidak bisa diubah.');
        $wasOpen = ! $workOrder->out_at;
        $this->save($workOrder, $this->validated($request, $company));
        $wasOpen && $workOrder->out_at && Feed::workOrderDone($workOrder);

        return redirect()->route('workshop.work-orders.show', ['company' => $company->code, 'workOrder' => $workOrder])->with('success', "Work order {$workOrder->number} disimpan.");
    }

    public function show(Company $company, WorkOrder $workOrder)
    {
        $wo = $workOrder->load('vehicle.owner', 'contact', 'driver', 'mechanics', 'receipts', 'lines.item', 'lines.mechanics');
        [$services, $parts] = $wo->lines->partition(fn ($l) => $l->item->kind === 'service');

        return Inertia::render('workshop/work-orders/show', ['workOrder' => [
            'id' => $wo->id, 'number' => $wo->number, 'vehicle' => $wo->vehicle->label, 'vehicleCode' => $wo->vehicle->code,
            // what the key points open: the hauling truck of an internal vehicle (same code), the driver, the billed contact, the mechanics
            'truckId' => ($truck = $wo->vehicle->type === 'internal' ? WorkshopBilling::truck($wo->vehicle->code) : null)?->id,
            'truckCompany' => $truck ? Company::cached($truck->company_id)->code : null,
            'driverId' => $wo->driver_id, 'contactId' => $wo->contact_id, 'contactCode' => $wo->contact?->code, 'done' => (bool) $wo->out_at, 'lark' => (bool) $wo->source,
            'inAt' => BusinessTime::iso($wo->in_at), 'outAt' => BusinessTime::iso($wo->out_at),
            'driver' => $wo->driver?->label, 'mechanics' => $wo->mechanics->map(fn ($m) => ['label' => $m->label, 'code' => $m->code])->values(), 'billTo' => $wo->bill_to,
            'billing' => $wo->billing, 'billingLabel' => WorkOrder::BILLINGS[$wo->billing], 'partner' => $wo->vehicle->owner?->name,
            'payment' => WorkOrder::PAYMENTS[$wo->payment], 'credit' => $wo->payment === 'credit', 'dueOn' => $wo->due_on?->translatedFormat('j M Y'),
            'complaint' => $wo->complaint, 'partsTotal' => $wo->parts_total, 'serviceTotal' => $wo->service_total, 'total' => $wo->total, 'cost' => $wo->cost,
            'paid' => $wo->receipts->sum('amount'),
            'parts' => $parts->map(fn (WorkOrderLine $l) => [
                'id' => $l->id, 'item' => $l->item->label, 'itemId' => $l->item_id, 'qty' => $l->qty, 'price' => $l->price, 'amount' => $l->amount, 'unitCost' => $l->unit_cost,
                'margin' => $l->unit_cost > 0 ? $l->amount - $l->qty * $l->unit_cost : null,
            ])->values(),
            'services' => $services->map(fn (WorkOrderLine $l) => [
                'id' => $l->id, 'item' => $l->item->label, 'itemId' => $l->item_id, 'mechanics' => $l->mechanics->map(fn ($m) => ['label' => $m->name, 'code' => $m->code])->values(), 'qty' => $l->qty, 'price' => $l->price, 'amount' => $l->amount,
                'share' => $l->mechanics->isEmpty() ? null : $l->amount * WorkOrder::MECHANIC_SHARE / $l->mechanics->count(),
            ])->values(),
            'receipts' => $wo->receipts->sortBy('date')->map(fn ($r) => ['id' => $r->id, 'date' => $r->date->translatedFormat('j M Y'), 'amount' => $r->amount, 'note' => $r->note])->values(),
        ], 'mechanicShare' => WorkOrder::MECHANIC_SHARE]);
    }

    /** The vehicle leaves now: stock goes out and the invoice is posted. */
    public function finish(Company $company, WorkOrder $workOrder)
    {
        abort_if((bool) $workOrder->out_at, 409, 'Work order ini sudah selesai.');
        if (! $workOrder->lines()->exists()) {
            return back()->with('error', 'Tambahkan barang atau jasa dulu.');
        }
        try {
            DB::transaction(function () use ($workOrder) {
                $workOrder->update(['out_at' => now()]);
                $workOrder->post();
            });
        } catch (ValidationException $e) {
            return back()->with('error', collect($e->errors())->flatten()->first());
        }

        Feed::workOrderDone($workOrder->refresh());

        return back()->with('success', "{$workOrder->number} selesai dan diposting.");
    }
}
