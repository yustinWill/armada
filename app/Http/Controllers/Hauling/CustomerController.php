<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\ChangeLog;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\Rate;
use App\Models\Hauling\Trip;
use App\Support\BusinessTime;
use Illuminate\Support\Collection;
use Inertia\Inertia;

/**
 * Pelanggan Hauling (user, 2026-11-13: one page per customer instead of a separate Tarif page): who is billed, at
 * which tarif, what they still owe, their trips, and who changed the customer or its tarif.
 */
class CustomerController extends Controller
{
    /** Customers with a Hauling tarif or a trip. */
    private function customers(): Collection
    {
        return Contact::role('customer')->where(fn ($q) => $q->whereIn('id', Rate::select('customer_id'))->orWhereIn('id', Trip::select('customer_id')))
            ->orderBy('code')->get();
    }

    private static function rate(Rate $r): array
    {
        return $r->only('id', 'customer_id', 'rate_ton_km', 'weight_basis', 'shrink_tolerance_pct') + [
            'validFrom' => $r->valid_from->toDateString(), 'validFromLabel' => $r->valid_from->translatedFormat('j M Y'), 'basisLabel' => Rate::BASES[$r->weight_basis],
        ];
    }

    public function index(Company $company)
    {
        $today = BusinessTime::today()->toDateString();
        $since = BusinessTime::today()->subDays(29)->toDateString();
        $rates = Rate::where('valid_from', '<=', $today)->orderByDesc('valid_from')->get()->unique('customer_id')->keyBy('customer_id');
        $trips = Trip::where('status', 'done')->where('date', '>=', $since)->selectRaw('customer_id, COUNT(*) n, SUM(billed_kg) kg')->groupBy('customer_id')->get()->keyBy('customer_id');
        $open = Invoice::withSum('payments', 'amount')->get()->groupBy('customer_id');

        return Inertia::render('hauling/customers/index', [
            'customers' => $this->customers()->map(fn (Contact $c) => [
                'id' => $c->id, 'label' => $c->label,
                'rate' => isset($rates[$c->id]) ? self::rate($rates[$c->id]) : null,
                'trips30' => (int) ($trips[$c->id]->n ?? 0), 'tonnes30' => round(($trips[$c->id]->kg ?? 0) / 1000, 1),
                'receivable' => round(($open[$c->id] ?? collect())->sum(fn (Invoice $i) => max(0, $i->balance())), 2),
                'overdue' => round(($open[$c->id] ?? collect())->filter(fn (Invoice $i) => $i->balance() > 0 && $i->due_on->lte(BusinessTime::today()))->sum(fn (Invoice $i) => $i->balance()), 2),
            ])->values(),
            'bases' => collect(Rate::BASES)->map(fn ($label, $value) => compact('value', 'label'))->values(),
            'options' => Contact::role('customer')->orderBy('code')->get()->map->option(),
        ]);
    }

    public function show(Company $company, Contact $contact)
    {
        $rates = Rate::where('customer_id', $contact->id)->orderByDesc('valid_from')->get();
        $invoices = Invoice::with('period')->withSum('payments', 'amount')->where('customer_id', $contact->id)->orderByDesc('date')->get();
        $trips = Trip::with('truck', 'route')->where('customer_id', $contact->id)->where('status', '!=', 'cancelled')->orderByDesc('date')->orderByDesc('number')->limit(300)->get();
        $history = collect(ChangeLog::history(Contact::class, $contact->id, ['code' => ['Kode', ''], 'name' => ['Nama', ''], 'phone' => ['Telepon', ''], 'note' => ['Catatan', '']]))
            ->merge(ChangeLog::history(Rate::class, $rates->pluck('id')->all(), [
                'valid_from' => ['Tarif berlaku mulai', ''], 'rate_ton_km' => ['Tarif per ton-km', 'Rp'], 'weight_basis' => ['Berat ditagih', ''], 'shrink_tolerance_pct' => ['Toleransi susut', '%'],
            ]))->sortByDesc('id')->values();

        return Inertia::render('hauling/customers/show', [
            'customer' => $contact->only('id', 'code', 'name', 'phone', 'note') + ['label' => $contact->label],
            'rates' => $rates->map(fn (Rate $r) => self::rate($r))->values(),
            'invoices' => $invoices->map(fn (Invoice $i) => [
                'id' => $i->id, 'number' => $i->number, 'date' => $i->date->translatedFormat('j M Y'), 'period' => $i->period?->name,
                'amount' => $i->amount, 'paid' => $i->paid(), 'balance' => $i->balance(), 'due' => $i->due_on->translatedFormat('j M Y'),
                'overdue' => $i->balance() > 0 && $i->due_on->lte(BusinessTime::today()), 'status' => $i->status(),
            ]),
            'trips' => $trips->map(fn (Trip $t) => [
                'id' => $t->id, 'number' => $t->number, 'date' => $t->date->translatedFormat('j M Y'), 'truckId' => $t->truck_id, 'truck' => $t->truck->code,
                'route' => $t->route?->code, 'routeId' => $t->route_id, 'status' => $t->status, 'tonnes' => round(($t->billed_kg ?? 0) / 1000, 2),
                'rate' => $t->rate_ton_km, 'income' => $t->income, 'invoiced' => (bool) $t->invoice_id,
            ]),
            'history' => $history,
            'bases' => collect(Rate::BASES)->map(fn ($label, $value) => compact('value', 'label'))->values(),
        ]);
    }
}
