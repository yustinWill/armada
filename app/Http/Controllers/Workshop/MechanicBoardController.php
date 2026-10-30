<?php

namespace App\Http\Controllers\Workshop;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Period;
use App\Models\Workshop\LineMechanic;
use App\Models\Workshop\WorkOrder;
use App\Services\Workshop\Commissions;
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
        $mechanics = Contact::role('mechanic')->orderBy('code')->get();
        $current = Commissions::defaultPeriod($company->id);
        $occupancy = $current ? Commissions::forPeriod($current)->pluck('occupancy', 'id') : collect();
        $job = fn (WorkOrder $wo) => [
            'id' => $wo->id, 'number' => $wo->number, 'vehicle' => $wo->vehicle->code, 'complaint' => $wo->complaint,
            'inAt' => $wo->in_at->translatedFormat('j M H:i'), 'mechanics' => $wo->mechanics->pluck('id'),
        ];

        $period = $request->has('period') ? Period::find($request->query('period')) : $current;
        $mechanic = $request->integer('mechanic') ?: null;
        $log = LineMechanic::query()
            ->join('workshop_work_order_lines as l', 'l.id', '=', 'workshop_line_mechanics.line_id')
            ->join('workshop_work_orders as w', 'w.id', '=', 'l.work_order_id')
            ->where('w.company_id', $company->id)->whereNotNull('w.date')
            ->when($period, fn ($q) => $q->whereBetween('w.date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()]))
            ->when($mechanic, fn ($q) => $q->where('workshop_line_mechanics.contact_id', $mechanic))
            ->select('workshop_line_mechanics.*', 'w.date as wo_date')
            ->with('contact', 'line.item', 'line.mechanics', 'line.workOrder.vehicle');

        return Inertia::render('workshop/board', [
            'stats' => [
                'mechanics' => $mechanics->count(), 'idle' => $mechanics->reject(fn ($m) => $open->contains(fn ($wo) => $wo->mechanics->contains($m)))->pluck('name'),
                'open' => $open->count(), 'occupancy' => $occupancy->avg() ?? 0, 'period' => $current?->name,
            ],
            'waiting' => $open->filter(fn ($wo) => $wo->mechanics->isEmpty())->map($job)->values(),
            'board' => $mechanics->map(fn (Contact $m) => [
                'id' => $m->id, 'label' => $m->label, 'name' => $m->name, 'occupancy' => $occupancy[$m->id] ?? 0,
                'job' => ($wo = $open->first(fn ($wo) => $wo->mechanics->contains($m))) ? $job($wo) + [
                    'with' => $wo->mechanics->reject(fn ($x) => $x->is($m))->pluck('name'),
                ] : null,
            ]),
            'open' => $open->map(fn ($wo) => ['value' => $wo->id, 'label' => "[{$wo->number}] {$wo->vehicle->code} · "
                .($wo->mechanics->isEmpty() ? 'menunggu' : $wo->mechanics->pluck('name')->implode(', '))]),
            'mechanics' => $mechanics->map(fn ($m) => ['value' => $m->id, 'label' => $m->label]),
            'log' => TableQuery::paginate($log, $request, ['contact.name', 'line.workOrder.number', 'line.workOrder.vehicle.code', 'line.item.name'], ['wo_date'], 'wo_date')
                ->through(fn (LineMechanic $r) => [
                    'id' => $r->id, 'date' => $r->line->workOrder->date->translatedFormat('j M Y'), 'mechanic' => $r->contact->name,
                    'workOrderId' => $r->line->work_order_id, 'number' => $r->line->workOrder->number, 'vehicle' => $r->line->workOrder->vehicle->code,
                    'service' => $r->line->item->label, 'with' => $r->line->mechanics->where('id', '!=', $r->contact_id)->pluck('name')->implode(', '),
                    'fee' => $r->line->amount, 'mine' => $r->line->amount * $r->share * WorkOrder::MECHANIC_SHARE,
                ]),
            'filters' => [
                'period' => $request->has('period') ? $request->query('period') : $current?->id, 'mechanic' => $mechanic,
                'q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir'),
            ],
            'periods' => Period::orderByDesc('starts_on')->get()->map(fn ($p) => ['value' => (string) $p->id, 'label' => $p->name]),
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
