<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\ChangeLog;
use App\Models\Company;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Services\Hauling\Productivity;
use App\Services\Kantin\Report;
use App\Services\Owner\Figures;
use App\Services\Workshop\Commissions;
use App\Support\BusinessTime;
use App\Support\TableQuery;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Illuminate\Support\Arr;
use Inertia\Inertia;
use Inertia\Response;

/** The owner's all-companies pages under /pemilik, read-only. The owner and the group accountant (is_accountant, branch ui/roles); every figure comes from App\Services\Owner\Figures. */
class OwnerController extends Controller implements HasMiddleware
{
    /** What each logged record is, in Bahasa (ChangeLog::subject_type); anything else shows its class name. */
    private const TYPES = [
        'Kantin\\Sale' => 'Penjualan kantin', 'Purchase' => 'Pembelian', 'PurchasePayment' => 'Bayar pemasok', 'Deduction' => 'Potongan',
        'Item' => 'Barang', 'Contact' => 'Kontak', 'Period' => 'Periode', 'Company' => 'Perusahaan', 'User' => 'Pengguna', 'Attachment' => 'Lampiran',
        'Workshop\\WorkOrder' => 'Work order', 'Workshop\\Receipt' => 'Terima bayar bengkel', 'Workshop\\Opname' => 'Stok opname',
        'Workshop\\Commission' => 'Komisi mekanik', 'Workshop\\Vehicle' => 'Kendaraan', 'Hauling\\Trip' => 'Surat tugas',
        'Hauling\\FuelClaim' => 'Klaim solar', 'Hauling\\Expense' => 'Biaya lain', 'Hauling\\Invoice' => 'Tagihan pelanggan',
        'Hauling\\InvoicePayment' => 'Bayar tagihan', 'Hauling\\Slip' => 'Slip sopir', 'Hauling\\Settlement' => 'Settlement mitra',
        'Hauling\\Truck' => 'Truk', 'Hauling\\TankCheck' => 'Cek tangki', 'Hauling\\Route' => 'Rute', 'Hauling\\Rate' => 'Tarif',
        'Hauling\\Wage' => 'Upah', 'Hauling\\Place' => 'Pit & pelabuhan', 'Hauling\\Setting' => 'Pengaturan hauling',
        'Shared\\PaySlip' => 'Gaji karyawan', 'Shared\\OperatingCost' => 'Biaya operasional', 'Shared\\Employee' => 'Karyawan',
    ];

    private const MENU = [
        'Ikhtisar' => [['Ringkasan', 'owner.index'], ['Laba Rugi', 'owner.profit']],
        'Hauling' => [['Laba per Truk', 'owner.trucks'], ['Sopir', 'owner.drivers'], ['Rute', 'owner.routes']],
        'Bengkel & Kantin' => [['Bengkel', 'owner.workshop'], ['Kantin', 'owner.kantin']],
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
                ->map(fn ($i) => ['label' => $i[0], 'href' => route($i[1])])->all()])->values(),
            'periods' => $this->figures->periods(),
            'period' => $this->code($request),
            ...$this->figures->picker($this->code($request)),
            ...$props,
        ]);
    }

    private function code(Request $request): ?string
    {
        return $this->figures->periodCode($request->query('periode'));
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
        $tolerance = (float) Setting::for($hl->id)->fuel_tolerance_pct;
        $open = fn (string $co) => $receivables->where('company', $co);

        return $this->render('index', $request, [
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
            'intercompany' => $this->figures->intercompany($code),
            // partner trucks are in the truck total but are the partner's in Laba Rugi (settlement): the page bridges the two
            'hauling' => ['trips' => $trucks->sum('trips'), 'tonnes' => $trucks->sum('tonnes'), 'trucks' => $trucks->count(), 'partner' => $trucks->where('own', false)->sum('profit')],
            'lossTrucks' => $trucks->where('profit', '<', 0)->sortBy('profit')->values()->map(fn ($r) => Arr::only($r, ['truck', 'partner', 'profit'])),
            'fuelOver' => $trucks->where('fuel_variance', '>', $tolerance)->sortByDesc('fuel_variance')->values()
                ->map(fn ($r) => ['truck' => $r['truck'], 'variance' => $r['fuel_variance'], 'liters' => $r['fuel_liters'] - $r['standard_liters']]),
            'tolerance' => $tolerance,
            'overdue' => $receivables->where('late', '>', 0)->groupBy(fn ($r) => "{$r['company']}|{$r['contact']}")
                ->map(fn ($rows) => ['company' => $rows[0]['company'], 'contact' => $rows[0]['contact'], 'ic' => $rows[0]['ic'],
                    'docs' => $rows->count(), 'late' => $rows->max('late'), 'open' => $rows->sum('open')])
                ->sortByDesc('open')->values(),
            'workshop' => $ws ? ['zeroLines' => $ws['zeroLines'], 'zeroSales' => $ws['zeroSales'], 'open' => $ws['open']] : null,
            'overpriced' => Report::overpriced($this->figures->company(Company::KANTIN))->map(fn ($i) => ['label' => $i->label, 'buy' => $i->buy_price, 'sell' => $i->sell_price])->values(),
            'unslipped' => $deductions->where('nets', Figures::NO_SLIP)->sum('amount'),
        ]);
    }

    public function trucks(Request $request)
    {
        $code = $this->code($request);
        $rows = $this->figures->trucks($code);
        $lifetime = $this->figures->truckLifetime()->keyBy('truck_id');
        $hl = $this->figures->company(Company::HAULING);

        return $this->render('trucks', $request, [
            'rows' => $rows->values()->map(fn ($r) => $r + ['lifetime' => $lifetime[$r['truck_id']] ?? null]),
            'lifetime' => $lifetime->values(),
            'periodCodes' => array_keys($lifetime->first()['profits'] ?? []),
            'idle' => Truck::withoutGlobalScopes()->with('partner')->where('company_id', $hl->id)->where('active', true)
                ->whereNotIn('id', $rows->keys())->orderBy('code')->get()
                ->map(fn (Truck $t) => ['code' => $t->code, 'partner' => $t->partner?->name, 'leasing' => $t->leasing_per_period]),
            'tolerance' => (float) Setting::for($hl->id)->fuel_tolerance_pct,
            // each truck's trips in the period, for its row's drill-down (the same trips TruckProfit sums)
            'tripsByTruck' => ($period = $this->figures->period(Company::HAULING, $code))
                ? Trip::withoutGlobalScopes()->with(['route' => fn ($q) => $q->withoutGlobalScopes()])->where('company_id', $hl->id)->where('status', 'done')
                    ->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])->orderBy('date')->get()
                    ->groupBy('truck_id')->map(fn ($trips) => $trips->map(fn (Trip $t) => [
                        'id' => $t->id, 'number' => $t->number, 'date' => $t->date->translatedFormat('j M'), 'route' => $t->route?->code,
                        'tonnes' => round(($t->billed_kg ?? 0) / 1000, 2), 'income' => $t->income, 'wage' => $t->wage,
                    ])->values())
                : (object) [],
            // only on the newest period: an older one is already billed
            'inWorkshop' => $code === $this->figures->periods()->first()['value'] ? $this->figures->inWorkshop() : (object) [],
        ]);
    }

    public function drivers(Request $request)
    {
        $period = $this->figures->period(Company::HAULING, $this->code($request));

        return $this->render('drivers', $request, [
            'rows' => $period ? Productivity::byDriver($period)->values() : [],
            'tolerance' => (float) Setting::for($this->figures->company(Company::HAULING)->id)->fuel_tolerance_pct,
        ]);
    }

    public function routes(Request $request)
    {
        $period = $this->figures->period(Company::HAULING, $this->code($request));

        return $this->render('routes', $request, [
            'rows' => $period ? Productivity::byRoute($period)->values() : [],
            'tolerance' => (float) Setting::for($this->figures->company(Company::HAULING)->id)->fuel_tolerance_pct,
        ]);
    }

    public function workshop(Request $request)
    {
        $code = $this->code($request);
        $period = $this->figures->period(Company::WORKSHOP, $code);

        return $this->render('workshop', $request, [
            'summary' => $this->figures->workshop($code),
            'byPeriod' => $this->figures->periods()->map(fn ($p) => ['code' => $p['value'], 'label' => $p['label']] + ($this->figures->workshop($p['value']) ?? [])),
            'mechanics' => $period ? Commissions::forPeriod($period)->filter(fn ($m) => $m['share'] > 0 || $m['service_lines'] > 0)->values() : [],
        ]);
    }

    public function kantin(Request $request)
    {
        $kt = $this->figures->company(Company::KANTIN);

        return $this->render('kantin', $request, [
            'summary' => $this->figures->kantin($this->code($request)),
            'byPeriod' => $this->figures->periods()->map(fn ($p) => ['code' => $p['value'], 'label' => $p['label']] + ($this->figures->kantin($p['value']) ?? [])),
            'owing' => Report::owing($kt->id)->orderByDesc('credit')->get()->map(fn ($c) => ['label' => $c->label, 'credit' => (float) $c->credit]),
            'overpriced' => Report::overpriced($kt)->map(fn ($i) => ['label' => $i->label, 'buy' => $i->buy_price, 'sell' => $i->sell_price])->values(),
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
        $codes = $this->figures->periods()->reverse()->values(); // oldest first, as columns

        return $this->render('profit', $request, [
            'columns' => $codes,
            // not 'companies': that name is the shared list the top bar's switch reads
            'perCompany' => collect([Company::HAULING, Company::WORKSHOP, Company::KANTIN])->map(fn ($co) => [
                'code' => $co, 'name' => $this->figures->company($co)->name,
                'pnl' => $codes->mapWithKeys(fn ($p) => [$p['value'] => $this->figures->pnl($co, $p['value'])]),
            ]),
            'intercompany' => $codes->mapWithKeys(fn ($p) => [$p['value'] => $this->figures->intercompany($p['value'])]),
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
                'action' => $l->action, 'type' => self::TYPES[$type = str_replace('App\\Models\\', '', $l->subject_type)] ?? $type,
                'label' => $l->label ?? '#'.$l->subject_id, 'changes' => $l->changes,
            ]),
            'actions' => ChangeLog::ACTIONS,
            'filters' => $request->only('q', 'aksi', 'co', 'sort', 'dir'),
        ]);
    }
}
