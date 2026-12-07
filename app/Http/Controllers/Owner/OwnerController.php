<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\ChangeLog;
use App\Models\Company;
use App\Models\Period;
use App\Models\Hauling\Truck;
use App\Services\Hauling\TruckStory;
use App\Services\Owner\Figures;
use App\Services\Workshop\Commissions;
use App\Support\BusinessTime;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Inertia\Inertia;
use Inertia\Response;

/** The owner's all-companies pages under /pemilik, read-only. The owner and the group accountant (is_accountant, branch ui/roles); every figure comes from App\Services\Owner\Figures. */
class OwnerController extends Controller implements HasMiddleware
{
    /** What each logged record is, in Bahasa (ChangeLog::subject_type); anything else shows its class name. */
    private const MENU = [
        'Ikhtisar' => [['Ringkasan', 'owner.index'], ['Laba Rugi', 'owner.profit']],
        // the same pages Hauling has (user, 2026-11-26: one page per topic): the owner opens them in Hauling's company
        'Hauling' => [['Kinerja Truk', 'hauling.trucks.status', ['company' => 'HL']], ['Sopir', 'hauling.reports.show', ['company' => 'HL', 'report' => 'sopir']], ['Rute', 'hauling.reports.show', ['company' => 'HL', 'report' => 'rute']]],
        'Bengkel & Kantin' => [['Bengkel', 'dashboard', ['company' => 'WS']], ['Kantin', 'dashboard', ['company' => 'KT']]],
        'Keuangan' => [['Piutang', 'owner.receivables'], ['Potongan', 'owner.deductions']],
        'Kontrol' => [['Riwayat Perubahan', 'owner.history']],
    ];

    public function __construct(private Figures $figures) {}

    public static function middleware(): array
    {
        return [new Middleware(fn (Request $request, $next) => $request->user()?->is_owner || $request->user()?->is_accountant ? $next($request) : abort(403))];
    }

    /** Every owner page gets the owner menu (in place of a company's `nav`), the period options and the chosen period code. */
    private function render(string $page, Request $request, array $props): Response
    {
        return Inertia::render("owner/{$page}", [
            'nav' => collect(self::MENU)->map(fn ($items, $group) => ['group' => $group, 'items' => collect($items)
                ->map(fn ($i) => ['label' => $i[0], 'href' => route($i[1], $i[2] ?? [])])->all()])->values(),
            'periods' => $this->figures->periods(),
            'period' => $this->code($request),
            // what each company's page takes to open the same span (?period=<id>, or for a month ?view=range&from=&to=): the owner's links into them
            'scopeQuery' => collect([Company::HAULING, Company::WORKSHOP, Company::KANTIN])->mapWithKeys(fn ($co) => [$co => (object) $this->figures->query($co, $this->code($request))]),
            ...$this->figures->picker($this->code($request)),
            ...$props,
        ]);
    }

    private function code(Request $request): ?string
    {
        // ?periode=2026-10-P1 is one period, ?bulan=2026-10 the month of both its periods (user, 2026-11-26)
        return $this->figures->periodCode($request->query('bulan') ?? $request->query('periode'));
    }

    /**
     * Pendapatan and laba per company of one period (or month) and of the ones compared with it, as the chart counts them (user, 2026-11-29):
     * `?dasar=` is the one looked at, by default the picked period, and `?banding=2026-10-P1,2026-09-P2` the ones compared with it, by default
     * the one just before it (the one just after when it is the first). `choices` is everything that can be picked; null with only one to pick.
     */
    private function versus(Request $request, ?string $code): ?array
    {
        $all = $this->figures->comparable($code);
        if ($all->count() < 2) {
            return null;
        }
        $base = $all->firstWhere('value', $request->query('dasar')) ?? $all->firstWhere('value', $code) ?? $all->first();
        $others = $all->where('value', '!=', $base['value'])->values();
        $asked = array_filter(explode(',', (string) $request->query('banding')));
        $picked = $others->filter(fn ($o) => in_array($o['value'], $asked, true))->take(4)->values();
        if ($picked->isEmpty()) { // the one just before the base, else (it is the oldest) the one just after
            $i = $all->search(fn ($o) => $o['value'] === $base['value']);
            $picked = collect([$all[$i + 1] ?? $all[$i - 1]]);
        }
        $figures = function (array $o) {
            $trucks = $this->figures->trucks($o['value']);
            $ws = $this->figures->workshop($o['value']);
            $kt = $this->figures->kantin($o['value']);

            return [
                'code' => $o['value'], 'name' => $o['short'],
                'companies' => [
                    Company::HAULING => ['sales' => $trucks->sum('income'), 'margin' => $trucks->sum('profit')],
                    Company::WORKSHOP => ['sales' => $ws['sales'] ?? 0, 'margin' => $ws['margin'] ?? 0],
                    Company::KANTIN => ['sales' => $kt['amount'] ?? 0, 'margin' => $kt['margin'] ?? 0],
                ],
            ];
        };

        return ['choices' => $all, 'base' => $figures($base), 'items' => $picked->map($figures)->values()];
    }

    public function index(Request $request)
    {
        $code = $this->code($request);
        $trucks = $this->figures->trucks($code);
        $ws = $this->figures->workshop($code);
        $kt = $this->figures->kantin($code);
        $receivables = $this->figures->receivables();
        $deductions = $this->figures->deductions();
        $hl = $this->figures->company(Company::HAULING);
        $open = fn (string $co) => $receivables->where('company', $co);
        $period = $this->figures->period(Company::HAULING, $code);
        $fleet = Truck::withoutGlobalScopes()->whereIn('id', $trucks->keys())->get();
        $days = $period ? collect(TruckStory::days($hl->id, $period->starts_on->toDateString(), $period->ends_on->toDateString(), $fleet)) : collect();
        $count = fn ($rows) => collect(['trip', 'workshop', 'idle'])->mapWithKeys(fn ($st) => [$st => collect($rows)->where('status', $st)->count()])->all();

        // the day with the most rit (today is not over) and the customer most of that day's rit were for (user, 2026-11-30)
        $peakDay = $days->flatten(1)->where('status', '!=', 'future')->where('date', '!=', BusinessTime::today()->toDateString())->groupBy('date')
            ->map(fn ($rows) => (int) collect($rows)->sum(fn ($r) => $r['trips'] ?? 0))->filter()->sortDesc()->take(1);
        $peak = $peakDay->isEmpty() ? null : (function () use ($peakDay, $hl) {
            $date = $peakDay->keys()->first();
            $top = \App\Models\Hauling\Trip::withoutGlobalScopes()->with('customer')->where('company_id', $hl->id)->where('status', 'done')->whereDate('date', $date)->get()
                ->groupBy('customer_id')->map->count()->sortDesc()->take(1);

            return ['label' => Carbon::parse($date)->translatedFormat('j M'), 'rit' => $peakDay->first(),
                'customer' => $top->isEmpty() ? null : \App\Models\Contact::withoutGlobalScopes()->find($top->keys()->first())?->label, 'customerRit' => $top->first() ?? 0];
        })();

        // the period's finished trips, for who they were for and where they went
        $periodTrips = $period ? \App\Models\Hauling\Trip::withoutGlobalScopes()->where('company_id', $hl->id)->where('status', 'done')->with('customer:id,code,name', 'route.origin', 'route.destination')
            ->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])->get() : collect();

        return $this->render('index', $request, [
            // one row per truck: its laba and what it did with the period's days (user, 2026-11-24)
            'fleet' => $trucks->sortByDesc('profit')->values()->map(fn ($r) => Arr::only($r, ['truck_id', 'truck', 'partner', 'trips', 'profit', 'income']) + ['days' => $count($days[$r['truck_id']] ?? [])]),
            'dayDetail' => $period ? TruckStory::dayDetail($hl->id, $period->starts_on->toDateString(), $period->ends_on->toDateString(), $fleet, $days->all()) : (object) [],
            'fleetDays' => $days->flatten(1)->where('status', '!=', 'future')->groupBy('date')->sortKeys()
                ->map(fn ($rows, $date) => ['date' => $date, 'label' => Carbon::parse($date)->translatedFormat('j M'), 'rit' => (int) collect($rows)->sum(fn ($r) => $r['trips'] ?? 0)] + $count($rows))->values(),
            'aging' => collect([Company::HAULING, Company::WORKSHOP, Company::KANTIN])->map(fn ($co) => ['code' => $co]
                + collect(array_keys(Figures::AGES))->mapWithKeys(fn ($age) => [$age => (float) $open($co)->where('age', $age)->sum('open')])->all()),
            'ages' => Figures::AGES,
            // what falls due to collect and to pay, late and week by week from today (Hutang is Bengkel's and Kantin's: Hauling has no purchases)
            // not 'companies': that name is the shared list the top bar's switch reads
            'perCompany' => collect([
                [Company::HAULING, $trucks->sum('income'), $trucks->sum('profit'), 'laba truk'],
                [Company::WORKSHOP, $ws['sales'] ?? 0, $ws['margin'] ?? 0, 'penjualan − HPP'],
                [Company::KANTIN, $kt['amount'] ?? 0, $kt['margin'] ?? 0, 'penjualan − HPP'],
            ])->map(fn ($c) => [
                'code' => $c[0], 'name' => $this->figures->company($c[0])->name, 'sales' => $c[1], 'margin' => $c[2], 'marginNote' => $c[3],
                'receivable' => $open($c[0])->sum('open'), 'overdue' => $open($c[0])->where('late', '>', 0)->sum('open'),
                'potong' => $deductions->where('company', $c[0])->sum('amount'),
            ]),
            // the same sales and laba for the period (or month) just before, to read "am I doing better" (user, 2026-11-29)
            'versus' => $this->versus($request, $code),
            'ritPeak' => $peak,
            // partner trucks are in the truck total but are the partner's in Laba Rugi (settlement): the page bridges the two
            'hauling' => ['trips' => $trucks->sum('trips'), 'tonnes' => $trucks->sum('tonnes'), 'trucks' => $trucks->count(), 'partner' => $trucks->where('own', false)->sum('profit')],
            // where the costs went, as the chart's Biaya counts them (Hauling's truck costs, Bengkel's and Kantin's HPP), biggest first;
            // not gaji, Biaya Operasional or the partners' share: those are in Laba Rugi
            'costs' => collect([Company::HAULING, Company::WORKSHOP, Company::KANTIN])->flatMap(function ($co) use ($code) {
                $pnl = $this->figures->pnl($co, $code);

                return collect($pnl['hpp'] ?? [])->concat(collect($pnl['beban'] ?? [])->filter(fn ($l) => str_starts_with($l[0], 'Leasing')))
                    ->map(fn ($l) => ['label' => $l[0] === 'Bengkel WSTA' ? 'Bengkel WSTA (antarperusahaan)' : $l[0], 'amount' => (float) $l[1], 'company' => $co]);
            })->filter(fn ($l) => $l['amount'] > 0)->sortByDesc('amount')->values(),
            // tonnes hauled per day in the span, beside each day's rit (the trend's Ton view)
            'tonnesByDay' => $period ? \App\Models\Hauling\Trip::withoutGlobalScopes()->where('company_id', $hl->id)->where('status', 'done')
                ->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])->groupBy('date')
                ->selectRaw('date, SUM(billed_kg) / 1000.0 t')->toBase()->get()->mapWithKeys(fn ($r) => [substr((string) $r->date, 0, 10) => round((float) $r->t, 1)]) : (object) [],
            // who the period's income came from (the trucks' income, split by customer), biggest first (user, 2026-12-07: just the share, the rest is on the customer's page)
            'customers' => $periodTrips->groupBy('customer_id')
                ->map(fn ($t) => ['id' => $t[0]->customer_id, 'name' => $t[0]->customer?->label ?? '–', 'trips' => $t->count(), 'income' => (float) $t->sum('income')])
                ->sortByDesc('income')->values(),
            // the routes run most in the period (user, 2026-12-07: not a weekday average), with who and what they carried
            'topRoutes' => $periodTrips->groupBy('route_id')->map(fn ($t) => [
                'id' => $t[0]->route_id, 'code' => $t[0]->route?->code, 'name' => $t[0]->route ? "{$t[0]->route->origin?->name} → {$t[0]->route->destination?->name}" : '–',
                'rit' => $t->count(), 'tonnes' => round($t->sum('billed_kg') / 1000, 1), 'trucks' => $t->pluck('truck_id')->unique()->count(),
                'customer' => $t->groupBy('customer_id')->sortByDesc(fn ($g) => $g->count())->first()->first()->customer?->label,
            ])->sortByDesc('rit')->take(3)->values(),
            'lossTrucks' => $trucks->where('profit', '<', 0)->sortBy('profit')->values()->map(fn ($r) => Arr::only($r, ['truck', 'partner', 'profit'])),
            'overdue' => $receivables->where('late', '>', 0)->groupBy(fn ($r) => "{$r['company']}|{$r['contact']}")
                ->map(fn ($rows) => ['company' => $rows[0]['company'], 'contact' => $rows[0]['contact'], 'ic' => $rows[0]['ic'],
                    'docs' => $rows->count(), 'late' => $rows->max('late'), 'open' => $rows->sum('open')])
                ->sortByDesc('open')->values(),
        ]);
    }

    public function receivables(Request $request)
    {
        return $this->render('receivables', $request, ['rows' => $this->figures->receivables(), 'ages' => Figures::AGES, 'today' => BusinessTime::today()->toDateString()]);
    }

    public function deductions(Request $request)
    {
        return $this->render('deductions', $request, ['rows' => $this->figures->deductions()]);
    }

    public function profit(Request $request)
    {
        $code = $this->code($request); // one period, chosen in the picker (user, 2026-11-26)

        return $this->render('profit', $request, [
            'tab' => in_array($request->query('co'), [Company::HAULING, Company::WORKSHOP, Company::KANTIN], true) ? $request->query('co') : 'ALL', // a chart's click opens its company
            // not 'companies': that name is the shared list the top bar's switch reads
            'perCompany' => collect([Company::HAULING, Company::WORKSHOP, Company::KANTIN])->map(fn ($co) => [
                'code' => $co, 'name' => $this->figures->company($co)->name, 'pnl' => $this->figures->pnl($co, $code),
                'sources' => $this->figures->sources($co, $code),
            ]),
            'intercompany' => $this->figures->intercompany($code),
        ]);
    }

    /** Riwayat Perubahan: newest first; ?q= a number, name or user, ?aksi= created|updated|deleted, ?co= HL|WS|KT. */
    public function history(Request $request)
    {
        $query = ChangeLog::with('user:id,name', 'company:id,code')
            ->when(array_key_exists($request->query('aksi'), ChangeLog::ACTIONS), fn ($q) => $q->where('action', $request->query('aksi')))
            ->when($request->query('co'), fn ($q, $co) => $q->whereHas('company', fn ($c) => $c->where('code', $co)));

        return $this->render('history', $request, [
            'logs' => TableQuery::paginate($query, $request, ['label', 'user.name'], ['created_at'], 'created_at')->through(fn (ChangeLog $l) => [
                'id' => $l->id, 'at' => $l->created_at->toIso8601String(), 'user' => $l->user->name, 'company' => $l->company?->code,
                'action' => $l->action, 'type' => ChangeLog::TYPES[$type = str_replace('App\\Models\\', '', $l->subject_type)] ?? $type,
                'label' => $l->label ?? '#'.$l->subject_id, 'changes' => $l->changes,
            ]),
            'actions' => ChangeLog::ACTIONS,
            'filters' => $request->only('q', 'aksi', 'co', 'sort', 'dir'),
        ]);
    }
}
