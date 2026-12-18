<?php

namespace App\Http\Controllers\Workshop;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Period;
use App\Models\Workshop\LineMechanic;
use App\Models\Workshop\WorkOrder;
use App\Services\Workshop\Commissions;
use App\Services\Workshop\MechanicStatus;
use App\Support\BusinessTime;
use App\Support\Scope;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Who is on which vehicle now, vehicles waiting for a mechanic, occupancy this period, and each mechanic's work log. */
class MechanicBoardController extends Controller
{
    public function index(Request $request, Company $company)
    {
        $open = WorkOrder::open()->with('vehicle', 'mechanics')->orderBy('in_at')->get();
        // one who has left drops off, unless still on an open job
        $mechanics = Contact::mechanicsOf($company->id, $open->flatMap(fn (WorkOrder $wo) => $wo->mechanics->pluck('id')))->orderBy('code')->get()->filter(fn ($m) => $m->active || $open->contains(fn ($wo) => $wo->mechanics->contains($m)))->values();
        $current = Commissions::defaultPeriod($company->id);
        $occupancy = $current ? Commissions::forPeriod($current)->pluck('occupancy', 'id') : collect();
        $job = fn (WorkOrder $wo) => [
            'id' => $wo->id, 'number' => $wo->number, 'vehicle' => $wo->vehicle->code, 'complaint' => $wo->complaint,
            'inAt' => BusinessTime::iso($wo->in_at), 'mechanics' => $wo->mechanics->pluck('id'),
        ];

        // the standard picker; with nothing picked, the period commissions are being worked out for
        [$view, $period, $from, $to] = $request->hasAny(['view', 'period'])
            ? Scope::read($request) : ['period', $current, $current?->starts_on->toDateString(), $current?->ends_on->toDateString()];
        $mechanic = $request->integer('mechanic') ?: null;
        $log = LineMechanic::query()
            ->join('workshop_work_order_lines as l', 'l.id', '=', 'workshop_line_mechanics.line_id')
            ->join('workshop_work_orders as w', 'w.id', '=', 'l.work_order_id')
            ->where('w.company_id', $company->id)->whereNotNull('w.date')
            ->when($from, fn ($q) => $q->whereBetween('w.date', [$from, $to]))
            ->when($mechanic, fn ($q) => $q->where('workshop_line_mechanics.contact_id', $mechanic))
            ->select('workshop_line_mechanics.*', 'w.date as wo_date')
            ->with('contact', 'line.item', 'line.mechanics', 'line.workOrder.vehicle');

        return Inertia::render('workshop/board', [
            'stats' => [
                'mechanics' => $mechanics->count(), 'idle' => $mechanics->reject(fn ($m) => $open->contains(fn ($wo) => $wo->mechanics->contains($m)))->pluck('name'),
                'open' => $open->count(), 'occupancy' => $occupancy->avg() ?? 0, 'period' => $current?->name,
            ],
            'waiting' => $open->filter(fn ($wo) => $wo->mechanics->isEmpty())->map($job)->values(),
            'board' => MechanicStatus::all($company->id), // the Dasbor's board
            'open' => $open->map(fn ($wo) => ['value' => $wo->id, 'label' => "[{$wo->number}] {$wo->vehicle->code} · "
                .($wo->mechanics->isEmpty() ? 'menunggu' : $wo->mechanics->pluck('name')->implode(', '))]),
            'mechanics' => $mechanics->map->option(),
            'log' => TableQuery::paginate($log, $request, ['contact.name', 'line.workOrder.number', 'line.workOrder.vehicle.code', 'line.item.name'], ['wo_date'], 'wo_date')
                ->through(fn (LineMechanic $r) => [
                    'id' => $r->id, 'date' => $r->line->workOrder->date->translatedFormat('j M Y'), 'mechanic' => $r->contact->name,
                    'workOrderId' => $r->line->work_order_id, 'number' => $r->line->workOrder->number, 'vehicle' => $r->line->workOrder->vehicle->code,
                    'service' => $r->line->item->label, 'with' => $r->line->mechanics->where('id', '!=', $r->contact_id)->pluck('name')->implode(', '),
                    'fee' => $r->line->amount, 'mine' => $r->line->amount * $r->share * WorkOrder::MECHANIC_SHARE,
                ]),
            'filters' => [
                'mechanic' => $mechanic,
                'q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir'),
            ] + $request->only('view', 'period', 'from', 'to'),
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            'mechanicShare' => WorkOrder::MECHANIC_SHARE,
        ]);
    }

    public function assign(Request $request, Company $company)
    {
        $data = $request->validate([
            'work_order_id' => ['required', Rule::exists('workshop_work_orders', 'id')->where('company_id', $company->id)->whereNull('out_at')],
            'mechanics' => ['required', 'array', 'min:1'],
            'mechanics.*' => [Rule::exists('contacts', 'id')->where('is_mechanic', true)],
        ], [], ['work_order_id' => 'kendaraan di bengkel', 'mechanics' => 'mekanik']);
        $wo = WorkOrder::with('vehicle')->find($data['work_order_id']);
        $wo->mechanics()->syncWithoutDetaching($data['mechanics']);

        return back()->with('success', "Mekanik ditugaskan ke {$wo->vehicle->code}.");
    }
}
