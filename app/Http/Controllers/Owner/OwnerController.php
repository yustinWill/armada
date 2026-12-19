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
        'Keuangan' => [['Piutang', 'owner.receivables'], ['Potongan', 'owner.deductions']],
        'Kontrol' => [['Riwayat Perubahan', 'owner.history']],
    ];

    /** The owner menu: the owner pages, and the Hauling pages and Bengkel and Kantin Dasbor of every company (user, 2026-11-26: one page per topic). */
    private function menu(): array
    {
        $all = $this->figures->all();
        // a second company of a kind is told apart by its code: "Kinerja Truk · H2"
        $name = fn (string $label, Company $c) => $all->where('kind', $c->kind)->count() > 1 ? "{$label} · {$c->code}" : $label;
        $hauling = $all->where('kind', Company::HAULING)->flatMap(fn (Company $c) => [
            [$name('Kinerja Truk', $c), 'hauling.trucks.status', ['company' => $c->code]],
            [$name('Sopir', $c), 'hauling.reports.show', ['company' => $c->code, 'report' => 'sopir']],
            [$name('Rute', $c), 'hauling.reports.show', ['company' => $c->code, 'report' => 'rute']],
        ]);
        $others = $all->whereIn('kind', [Company::WORKSHOP, Company::KANTIN])
            ->map(fn (Company $c) => [$name(Company::KINDS[$c->kind], $c), 'dashboard', ['company' => $c->code]]);

        return array_filter(['Ikhtisar' => self::MENU['Ikhtisar'], 'Hauling' => $hauling->values()->all(), 'Bengkel & Kantin' => $others->values()->all()])
            + array_slice(self::MENU, 1);
    }

    /** One company's sales and margin in its period of this code, as the chart counts them: laba truk for Hauling, penjualan − HPP otherwise. */
    private function sales(Company $c, ?string $code): array
    {
        return match ($c->kind) {
            Company::HAULING => (fn ($t) => [$t->sum('income'), $t->sum('profit'), 'laba truk'])($this->figures->trucks($c->code, $code)),
            Company::WORKSHOP => (fn ($w) => [$w['sales'] ?? 0, $w['margin'] ?? 0, 'penjualan − HPP'])($this->figures->workshop($c->code, $code)),
            default => (fn ($k) => [$k['amount'] ?? 0, $k['margin'] ?? 0, 'penjualan − HPP'])($this->figures->kantin($c->code, $code)),
        };
    }

    public function __construct(private Figures $figures) {}

    public static function middleware(): array
    {
        return [new Middleware(fn (Request $request, $next) => $request->user()?->is_owner || $request->user()?->is_accountant ? $next($request) : abort(403))];
    }

    /** Every owner page gets the owner menu (in place of a company's `nav`), the period options and the chosen period code. */
    private function render(string $page, Request $request, array $props): Response
    {
        return Inertia::render("owner/{$page}", [
            'nav' => collect($this->menu())->map(fn ($items, $group) => ['group' => $group, 'items' => collect($items)
                ->map(fn ($i) => ['label' => $i[0], 'href' => route($i[1], $i[2] ?? [])])->all()])->values(),
            'periods' => $this->figures->periods(),
            'period' => $this->code($request),
            // what each company's page takes to open the same span (?period=<id>, or for a month ?view=range&from=&to=): the owner's links into them
            'scopeQuery' => $this->figures->all()->mapWithKeys(fn (Company $c) => [$c->code => (object) $this->figures->query($c->code, $this->code($request))]),
            // every company, kind by kind: what the owner pages list and colour (`kind` HL, WS or KT)
            'companyList' => $this->figures->all()->map(fn (Company $c) => $c->only('code', 'name', 'short', 'kind'))->values(),
            ...$this->figures->picker($this->code($request)),
            ...$props,
        ]);
    }

    private function code(Request $request): ?string
    {
        // ?periode=2026-10-P1 is one period, ?bulan=2026-10 the month of both its periods (user, 2026-11-26); with neither, the
        // month of the newest period, not a period that may have started today (user, 2026-12-19)
        return $this->figures->periodCode($request->query('bulan') ?? $request->query('periode') ?? substr((string) $this->figures->periodCode(null), 0, 7));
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
        $figures = fn (array $o) => [
            'code' => $o['value'], 'name' => $o['short'],
            'companies' => $this->figures->all()->mapWithKeys(fn (Company $c) => [$c->code => array_combine(['sales', 'margin'], array_slice($this->sales($c, $o['value']), 0, 2))])->all(),
        ];

        return ['choices' => $all, 'base' => $figures($base), 'items' => $picked->map($figures)->values()];
    }

    public function index(Request $request)
    {
        $code = $this->code($request);
        $all = $this->figures->all();
        $haulers = $all->where('kind', Company::HAULING)->values();
        // the Hauling panels add up every Hauling company: its trucks' rows and its days, each in its own period of this code
        $periods = $haulers->mapWithKeys(fn (Company $c) => [$c->code => $this->figures->period($c->code, $code)])->filter();
        $trucks = $haulers->flatMap(fn (Company $c) => $this->figures->trucks($c->code, $code)->map(fn ($r) => $r + ['company' => $c->code]))->keyBy('truck_id');
        $receivables = $this->figures->receivables();
        $deductions = $this->figures->deductions();
        $open = fn (string $co) => $receivables->where('company', $co);
        $period = $periods->first(); // the dates the day panels are drawn on: every company's period of a code has the same dates
        $byCompany = fn (callable $each) => $periods->map(fn ($p, $co) => $each($this->figures->company($co), $p));
        $days = collect($byCompany(fn (Company $c, $p) => TruckStory::days($c->id, $p->starts_on->toDateString(), $p->ends_on->toDateString(),
            Truck::withoutGlobalScopes()->whereIn('id', $trucks->where('company', $c->code)->keys())->get()))->reduce(fn ($carry, $d) => $carry + $d, []));
        $count = fn ($rows) => collect(['trip', 'workshop', 'idle'])->mapWithKeys(fn ($st) => [$st => collect($rows)->where('status', $st)->count()])->all();

        // the day with the most rit (today is not over) and the customer most of that day's rit were for (user, 2026-11-30)
        $peakDay = $days->flatten(1)->where('status', '!=', 'future')->where('date', '!=', BusinessTime::today()->toDateString())->groupBy('date')
            ->map(fn ($rows) => (int) collect($rows)->sum(fn ($r) => $r['trips'] ?? 0))->filter()->sortDesc()->take(1);
        $haulerIds = $haulers->pluck('id');
        $peak = $peakDay->isEmpty() ? null : (function () use ($peakDay, $haulerIds) {
            $date = $peakDay->keys()->first();
            $top = \App\Models\Hauling\Trip::withoutGlobalScopes()->with('customer')->whereIn('company_id', $haulerIds)->where('status', 'done')->whereDate('date', $date)->get()
                ->groupBy('customer_id')->map->count()->sortDesc()->take(1);

            return ['label' => Carbon::parse($date)->translatedFormat('j M'), 'rit' => $peakDay->first(),
                'customer' => $top->isEmpty() ? null : \App\Models\Contact::withoutGlobalScopes()->find($top->keys()->first())?->label, 'customerRit' => $top->first() ?? 0];
        })();

        // the period's finished trips, for who they were for and where they went
        $periodTrips = collect($byCompany(fn (Company $c, $p) => \App\Models\Hauling\Trip::withoutGlobalScopes()->where('company_id', $c->id)->where('status', 'done')
            ->with('customer:id,code,name', 'route.origin', 'route.destination')->whereBetween('date', [$p->starts_on->toDateString(), $p->ends_on->toDateString()])->get())->flatten(1));
        $codeOf = $haulers->pluck('code', 'id');

        return $this->render('index', $request, [
            // one row per truck: its laba and what it did with the period's days (user, 2026-11-24)
            'fleet' => $trucks->sortByDesc('profit')->values()->map(fn ($r) => Arr::only($r, ['truck_id', 'truck', 'partner', 'trips', 'profit', 'income', 'company']) + ['days' => $count($days[$r['truck_id']] ?? [])]),
            'dayDetail' => self::mergeDays($byCompany(fn (Company $c, $p) => TruckStory::dayDetail($c->id, $p->starts_on->toDateString(), $p->ends_on->toDateString(),
                Truck::withoutGlobalScopes()->whereIn('id', $trucks->where('company', $c->code)->keys())->get(), $days->only($trucks->where('company', $c->code)->keys())->all()))) ?: (object) [],
            'fleetDays' => $days->flatten(1)->where('status', '!=', 'future')->groupBy('date')->sortKeys()
                ->map(fn ($rows, $date) => ['date' => $date, 'label' => Carbon::parse($date)->translatedFormat('j M'), 'rit' => (int) collect($rows)->sum(fn ($r) => $r['trips'] ?? 0)] + $count($rows))->values(),
            'aging' => $all->map(fn (Company $c) => ['code' => $c->code]
                + collect(array_keys(Figures::AGES))->mapWithKeys(fn ($age) => [$age => (float) $open($c->code)->where('age', $age)->sum('open')])->all())->values(),
            'ages' => Figures::AGES,
            // what falls due to collect and to pay, late and week by week from today (Hutang is Bengkel's and Kantin's: Hauling has no purchases)
            // not 'companies': that name is the shared list the top bar's switch reads
            'perCompany' => $all->map(fn (Company $c) => [$c, ...$this->sales($c, $code)])->map(fn ($c) => [
                'code' => $c[0]->code, 'name' => $c[0]->name, 'kind' => $c[0]->kind, 'sales' => $c[1], 'margin' => $c[2], 'marginNote' => $c[3],
                'receivable' => $open($c[0]->code)->sum('open'), 'overdue' => $open($c[0]->code)->where('late', '>', 0)->sum('open'),
                'potong' => $deductions->where('company', $c[0]->code)->sum('amount'),
            ])->values(),
            // the same sales and laba for the period (or month) just before, to read "am I doing better" (user, 2026-11-29)
            'versus' => $this->versus($request, $code),
            'ritPeak' => $peak,
            // partner trucks are in the truck total but are the partner's in Laba Rugi (settlement): the page bridges the two
            'hauling' => ['trips' => $trucks->sum('trips'), 'tonnes' => $trucks->sum('tonnes'), 'trucks' => $trucks->count(), 'partner' => $trucks->where('own', false)->sum('profit')],
            // where the costs went, as the chart's Biaya counts them (Hauling's truck costs, Bengkel's and Kantin's HPP), biggest first;
            // not gaji, Biaya Operasional or the partners' share: those are in Laba Rugi
            'costs' => $all->pluck('code')->flatMap(function ($co) use ($code) {
                $pnl = $this->figures->pnl($co, $code);

                return collect($pnl['hpp'] ?? [])->concat(collect($pnl['beban'] ?? [])->filter(fn ($l) => str_starts_with($l[0], 'Leasing')))
                    ->map(fn ($l) => ['label' => $l[0] === 'Bengkel internal' ? 'Bengkel internal (antarperusahaan)' : $l[0], 'amount' => (float) $l[1], 'company' => $co]);
            })->filter(fn ($l) => $l['amount'] > 0)->sortByDesc('amount')->values(),
            // tonnes hauled per day in the span, beside each day's rit (the trend's Ton view)
            'tonnesByDay' => $periodTrips->isEmpty() ? (object) [] : $periodTrips->groupBy(fn ($t) => $t->date->toDateString())->sortKeys()
                ->map(fn ($t) => round($t->sum('billed_kg') / 1000, 1)),
            // who the period's income came from (the trucks' income, split by customer), biggest first (user, 2026-12-07: just the share, the rest is on the customer's page)
            'customers' => $periodTrips->groupBy('customer_id')
                ->map(fn ($t) => ['id' => $t[0]->customer_id, 'company' => $codeOf[$t[0]->company_id], 'name' => $t[0]->customer?->label ?? '–', 'trips' => $t->count(), 'income' => (float) $t->sum('income')])
                ->sortByDesc('income')->values(),
            // the routes run most in the period (user, 2026-12-07: not a weekday average), with who and what they carried
            'topRoutes' => $periodTrips->groupBy('route_id')->map(fn ($t) => [
                'id' => $t[0]->route_id, 'company' => $codeOf[$t[0]->company_id], 'code' => $t[0]->route?->code, 'name' => $t[0]->route ? "{$t[0]->route->origin?->name} → {$t[0]->route->destination?->name}" : '–',
                'rit' => $t->count(), 'tonnes' => round($t->sum('billed_kg') / 1000, 1), 'trucks' => $t->pluck('truck_id')->unique()->count(),
                'customer' => $t->groupBy('customer_id')->sortByDesc(fn ($g) => $g->count())->first()->first()->customer?->label,
            ])->sortByDesc('rit')->take(3)->values(),
            'lossTrucks' => $trucks->where('profit', '<', 0)->sortBy('profit')->values()->map(fn ($r) => Arr::only($r, ['truck', 'partner', 'profit', 'company'])),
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
            'tab' => in_array($request->query('co'), $this->figures->all()->pluck('code')->all(), true) ? $request->query('co') : 'ALL', // a chart's click opens its company
            // not 'companies': that name is the shared list the top bar's switch reads
            'perCompany' => $this->figures->all()->map(fn (Company $c) => [
                'code' => $c->code, 'name' => $c->name, 'kind' => $c->kind, 'pnl' => $this->figures->pnl($c->code, $code),
                'sources' => $this->figures->sources($c->code, $code),
            ])->values(),
            'intercompany' => $this->figures->intercompany($code),
        ]);
    }

    /** TruckStory::dayDetail of each Hauling company (keyed by code), as one map by date: the day's lists put together. */
    private static function mergeDays($perCompany): array
    {
        $out = [];
        foreach ($perCompany as $co => $days) {
            foreach ($days as $date => $day) {
                $day = array_map(fn ($list) => array_map(fn ($row) => $row + ['company' => $co], $list), $day); // each row links into its own company
                $out[$date] = isset($out[$date]) ? array_merge_recursive($out[$date], $day) : $day;
            }
        }

        return $out;
    }

    /** Riwayat Perubahan: newest first; ?q= a number, name or user, ?aksi= created|updated|deleted, ?co= a company code. */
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
