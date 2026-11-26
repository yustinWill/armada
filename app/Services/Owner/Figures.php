<?php

namespace App\Services\Owner;

use App\Models\Company;
use App\Models\Deduction;
use App\Models\Hauling\Expense;
use App\Models\Hauling\Invoice;
use App\Models\Kantin\Sale;
use App\Models\Period;
use App\Models\Shared\Employee;
use App\Models\Shared\OperatingCost;
use App\Models\Shared\PaySlip;
use App\Models\Workshop\WorkOrder;
use App\Models\Workshop\WorkOrderLine;
use App\Services\Hauling\TruckProfit;
use App\Services\Kantin\Report;
use App\Services\Payroll;
use App\Services\Workshop\Commissions;
use App\Support\BusinessTime;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * The owner's figures across HL, WS and KT. Each company has its own periods; the owner picks one period code
 * (2026-10-P1) and every company reads its period of that code. No company is bound here, so every query
 * filters by company itself. Truck figures come only from TruckProfit, kantin from Kantin\Report.
 */
class Figures
{
    public const NO_SLIP = 'Belum ada slip: tagih manual';

    public const AGES = ['current' => 'Belum jatuh tempo', 'd30' => '1–30 hari', 'd60' => '31–60 hari', 'd90' => '61–90 hari', 'older' => '> 90 hari'];

    /** @var array<string, Company> keyed by code */
    private array $companies;

    public function __construct()
    {
        $this->companies = Company::orderBy('id')->get()->keyBy('code')->all();
    }

    public function company(string $code): Company
    {
        return $this->companies[$code];
    }

    /** Period codes that have started (any company), newest first, as select options. */
    public function periods(): Collection
    {
        return Period::withoutGlobalScopes()->where('starts_on', '<=', BusinessTime::today()->toDateString())->orderByDesc('starts_on')->get()
            ->unique('code')->map(fn (Period $p) => ['value' => $p->code, 'label' => self::label($p)])->values();
    }

    /**
     * The standard period picker's periods for /pemilik (user, 2026-11-03): one per code across the companies, its id
     * the code (the owner pages pick by ?periode=<code>), and the picker's value for the chosen one.
     */
    public function picker(?string $code): array
    {
        $newest = $this->periods()->first()['value'] ?? null;
        $periods = Period::withoutGlobalScopes()->orderBy('starts_on')->get()->unique('code')->values();
        $chosen = $periods->firstWhere('code', $code);

        return [
            'choices' => $periods->map(fn (Period $p) => [
                'id' => $p->code, 'name' => $p->name, 'from' => $p->starts_on->toDateString(), 'to' => $p->ends_on->toDateString(),
                'closed' => $p->isLocked(), 'started' => $p->starts_on->lte(BusinessTime::today()), 'current' => $p->code === $newest,
            ])->all(),
            'scope' => ['view' => 'period', 'period' => $code, 'from' => $chosen?->starts_on->toDateString(), 'to' => $chosen?->ends_on->toDateString(),
                'label' => $chosen ? self::label($chosen) : 'Belum ada periode'],
        ];
    }

    /** The requested code if it exists, else the newest started one. */
    public function periodCode(?string $code): ?string
    {
        $codes = $this->periods()->pluck('value');

        return $codes->contains($code) ? $code : $codes->first();
    }

    public function period(string $company, ?string $code): ?Period
    {
        // a company not set up yet simply has no period: its figures are empty instead of an error
        return $code && isset($this->companies[$company])
            ? Period::withoutGlobalScopes()->where('company_id', $this->companies[$company]->id)->where('code', $code)->first() : null;
    }

    public static function label(Period $p): string
    {
        return "{$p->name} · {$p->starts_on->translatedFormat('j M')}–{$p->ends_on->translatedFormat('j M Y')}";
    }

    /** TruckProfit rows of HL's period with this code. */
    public function trucks(?string $code): Collection
    {
        $period = $this->period(Company::HAULING, $code);

        return $period ? TruckProfit::forPeriod($period) : collect();
    }

    /**
     * Per truck over every started HL period: profit per period (oldest first), lifetime, and the trend between the last
     * two finished periods (the running one is still filling up). No keep/sell verdict: the owner judges (user, 2026-11-13).
     */
    public function truckLifetime(): Collection
    {
        $today = BusinessTime::today()->toDateString();
        $periods = Period::withoutGlobalScopes()->where('company_id', $this->companies[Company::HAULING]->id)
            ->where('starts_on', '<=', $today)->orderBy('starts_on')->get();
        $byPeriod = $periods->mapWithKeys(fn (Period $p) => [$p->code => TruckProfit::forPeriod($p)]);
        $finished = $periods->filter(fn (Period $p) => $p->ends_on->toDateString() < $today)->pluck('code');

        return $byPeriod->flatMap(fn ($rows) => $rows->keys())->unique()->map(function ($id) use ($byPeriod, $finished) {
            $profits = $byPeriod->map(fn ($rows) => $rows[$id]['profit'] ?? 0.0);
            $any = $byPeriod->first(fn ($rows) => isset($rows[$id]))[$id];
            $closed = $profits->only($finished->all())->values();
            $trend = $closed->count() > 1 ? $closed->last() - $closed->slice(-2, 1)->first() : null;

            return ['truck_id' => $id, 'truck' => $any['truck'], 'own' => $any['own'], 'partner' => $any['partner'],
                'profits' => $profits->all(), 'lifetime' => $profits->sum(), 'trend' => $trend];
        })->sortBy('lifetime')->values();
    }

    /** HL trucks with an open WSTA work order now, by truck code: its cost reaches the truck only once the work order is billed. */
    public function inWorkshop(): array
    {
        return WorkOrder::withoutGlobalScopes()->where('company_id', $this->companies[Company::WORKSHOP]->id)->whereNull('out_at')
            ->with(['vehicle' => fn ($q) => $q->withoutGlobalScopes()])->orderBy('in_at')->get()
            ->filter(fn (WorkOrder $wo) => $wo->vehicle?->type === 'internal')
            ->mapWithKeys(fn (WorkOrder $wo) => [$wo->vehicle->code => ['number' => $wo->number, 'since' => BusinessTime::day($wo->in_at, 'j M'), 'total' => (float) $wo->total]])->all();
    }

    /**
     * Sales and laba/margin per company over the periods up to the one picked, oldest first: the same figures Ringkasan
     * shows for one period. ponytail: each period is its own few queries; cache closed periods if the list grows past 6.
     *
     * @return Collection<int, array{code: string, name: string, picked: bool, trips: int, sales: array<string, float>, margin: array<string, float>}>
     */
    public function trend(?string $code, int $n = 6): Collection
    {
        $upTo = Period::withoutGlobalScopes()->where('code', $code)->max('ends_on');

        return Period::withoutGlobalScopes()->where('starts_on', '<=', BusinessTime::today()->toDateString())->when($upTo, fn ($q) => $q->where('ends_on', '<=', $upTo))
            ->orderByDesc('starts_on')->get()->unique('code')->take($n)->reverse()->values()->map(function (Period $p) use ($code) {
                $trucks = $this->trucks($p->code);
                $ws = $this->workshop($p->code);
                $kt = $this->kantin($p->code);

                return ['code' => $p->code, 'name' => $p->name, 'picked' => $p->code === $code, 'trips' => $trucks->sum('trips'),
                    'sales' => [Company::HAULING => (float) $trucks->sum('income'), Company::WORKSHOP => (float) ($ws['sales'] ?? 0), Company::KANTIN => (float) ($kt['amount'] ?? 0)],
                    'margin' => [Company::HAULING => (float) $trucks->sum('profit'), Company::WORKSHOP => (float) ($ws['margin'] ?? 0), Company::KANTIN => (float) ($kt['margin'] ?? 0)]];
            });
    }

    /** The workshop's finished jobs of a period (no Lark opening balances): what its sales, HPP and Laba Rugi lines add up. */
    private function doneOrders(Period $period)
    {
        return WorkOrder::withoutGlobalScopes()->where('company_id', $period->company_id)->whereNotNull('out_at')->whereNull('source')
            ->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()]);
    }

    /** Bengkel WSTA in its period of this code: finished work orders, part HPP, commission, what went to hauling. */
    public function workshop(?string $code): ?array
    {
        $period = $this->period(Company::WORKSHOP, $code);
        if (! $period) {
            return null;
        }
        $done = $this->doneOrders($period);
        $zero = WorkOrderLine::whereIn('work_order_id', (clone $done)->select('id'))->whereNotNull('unit_cost')->where('unit_cost', '<=', 0);
        $sales = (float) (clone $done)->sum('total');
        $cost = (float) (clone $done)->sum('cost');

        return [
            'period' => self::label($period),
            'orders' => (clone $done)->count(), 'sales' => $sales, 'parts' => (float) (clone $done)->sum('parts_total'),
            'services' => (float) (clone $done)->sum('service_total'), 'hpp' => $cost, 'margin' => $sales - $cost,
            'commission' => (float) Commissions::forPeriod($period)->sum('share'),
            'toHauling' => $this->intercompany($code),
            'zeroLines' => (clone $zero)->count(), 'zeroSales' => (float) (clone $zero)->sum('amount'),
            'open' => WorkOrder::withoutGlobalScopes()->where('company_id', $period->company_id)->whereNull('out_at')->count(),
        ];
    }

    /** Workshop jobs billed to Armada Hauling in HL's period of this code: WS revenue = HL cost, eliminated in the combined P&L. */
    public function intercompany(?string $code): float
    {
        $period = $this->period(Company::HAULING, $code);

        return $period ? (float) Expense::withoutGlobalScopes()->where('company_id', $period->company_id)->whereNotNull('work_order_id')
            ->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])->sum('amount') : 0.0;
    }

    /** Kantin in its period of this code: Kantin\Report totals (cashier + sheet day totals). */
    public function kantin(?string $code): ?array
    {
        $period = $this->period(Company::KANTIN, $code);

        return $period ? ['period' => self::label($period)] + Report::total(Report::days($this->companies[Company::KANTIN], $period->starts_on, $period->ends_on)) : null;
    }

    /**
     * Every open customer receivable as of today: HL invoices, WS credit work orders, KT credit sales.
     * Row: company, contact, doc, date, due, amount, paid, open, late (days past due), age (key of AGES), ic (intercompany).
     */
    public function receivables(): Collection
    {
        $row = fn (string $company, string $contact, string $doc, $date, $due, float $amount, float $paid, bool $ic = false, ?string $note = null) => [
            'company' => $company, 'contact' => $contact, 'doc' => $doc, 'date' => $date->toDateString(), 'due' => $due->toDateString(),
            'amount' => $amount, 'paid' => $paid, 'open' => round($amount - $paid, 2), 'late' => $late = (int) $due->diffInDays(BusinessTime::today(), false),
            'age' => match (true) {
                $late <= 0 => 'current', $late <= 30 => 'd30', $late <= 60 => 'd60', $late <= 90 => 'd90', default => 'older'
            },
            'ic' => $ic, 'note' => $note,
        ];
        $hl = Invoice::withoutGlobalScopes()->where('company_id', $this->companies[Company::HAULING]->id)->with('customer')->withSum('payments', 'amount')->get()
            ->filter(fn (Invoice $i) => $i->balance() > 0)
            ->map(fn (Invoice $i) => $row(Company::HAULING, $i->customer->label, $i->number, $i->date, $i->due_on, $i->amount, $i->paid()));
        $ws = WorkOrder::withoutGlobalScopes()->where('company_id', $this->companies[Company::WORKSHOP]->id)->unpaid()->get()
            ->map(fn (WorkOrder $wo) => $row(Company::WORKSHOP, $wo->bill_to, $wo->number, $wo->date, $wo->due_on, $wo->total, (float) $wo->paid, $wo->contact_id === null, "Kendaraan {$wo->vehicle->code}"));
        // a kantin credit sale has no terms: it is due the day it is made
        $kt = Sale::withoutGlobalScopes()->where('company_id', $this->companies[Company::KANTIN]->id)->where('payment', 'credit')->whereNull('paid_at')->with('contact')->get()
            ->map(fn (Sale $s) => $row(Company::KANTIN, $s->contact?->label ?? 'Umum', $s->number, $s->date, $s->date, $s->total, 0.0));

        return $hl->concat($ws)->concat($kt)->sortByDesc('late')->values();
    }

    /**
     * Open potong rows (any company is owed), with where each nets: a driver's next slip and a partner's next settlement
     * (both HL) take every open row; a mechanic's next commission posting (WS) takes the rows up to that period's end.
     */
    public function deductions(): Collection
    {
        return Deduction::withoutGlobalScopes()->open()->with('contact', 'company')->orderBy('date')->get()
            ->map(fn (Deduction $d) => [
                'id' => $d->id, 'contact_id' => $d->contact_id, 'contact' => $d->contact->label, 'company' => $d->company->code,
                'date' => $d->date->toDateString(), 'amount' => $d->amount, 'source' => $d->source, 'note' => $d->note,
                'nets' => self::netsIn($d->contact),
            ]);
    }

    public static function netsIn($contact): string
    {
        return match (true) {
            $contact->is_partner => 'Settlement mitra · Hauling',
            $contact->is_driver => 'Slip sopir · Hauling',
            $contact->is_mechanic => 'Komisi mekanik · Bengkel',
            default => self::NO_SLIP,
        };
    }

    /**
     * P&L of one company in its period of this code: ['pendapatan' => [[label, v]], 'hpp' => …, 'beban' => …], or null.
     * HL: TruckProfit summed; a partner truck's profit is the partner's (settlement), so it leaves HL as "Bagian mitra".
     */
    public function pnl(string $company, ?string $code): ?array
    {
        $pnl = $this->operating($company, $code);
        if ($pnl && $company !== Company::HAULING && ($period = $this->period($company, $code))) {
            array_push($pnl['beban'], ...OperatingCost::forPeriod($period)); // Hauling's costs are per truck (Biaya Lain), already in operating()
        }
        if ($pnl && ($period = $this->period($company, $code)) && ($pay = Payroll::cost($period))['total'] > 0) {
            $pnl['beban'][] = [$pay['estimate'] > 0 ? 'Gaji karyawan (termasuk perkiraan gaji pokok Rp '.number_format($pay['estimate'], 0, ',', '.').' yang belum diposting)' : 'Gaji karyawan', $pay['total']];
        }

        return $pnl;
    }

    /** pnl() before staff salaries (App\Services\Payroll::cost). */
    private function operating(string $company, ?string $code): ?array
    {
        if ($company === Company::HAULING) {
            if (! $this->period($company, $code)) {
                return null;
            }
            $rows = $this->trucks($code);

            return [
                'pendapatan' => [['Pendapatan angkutan', $rows->sum('income')]],
                'hpp' => [['Upah sopir', $rows->sum('wages')], ['Solar', $rows->sum('fuel')], ['Bengkel WSTA', $rows->sum('wsta')], ['Bengkel luar', $rows->sum('workshop') - $rows->sum('wsta')], ['Biaya lain truk', $rows->sum('other')]],
                'beban' => [['Leasing truk', $rows->sum('leasing')], ['Bagian mitra (laba truk mitra)', $rows->where('own', false)->sum('profit')]],
            ];
        }
        if ($company === Company::WORKSHOP) {
            $w = $this->workshop($code);

            return $w ? [
                'pendapatan' => [['Penjualan sparepart', $w['parts']], ['Jasa servis', $w['services']]],
                'hpp' => [['HPP sparepart', $w['hpp']]],
                'beban' => [['Komisi mekanik', $w['commission']]],
            ] : null;
        }
        $k = $this->kantin($code);

        return $k ? ['pendapatan' => [['Penjualan kantin', $k['amount']]], 'hpp' => [['HPP barang', $k['hpp']]], 'beban' => []] : null;
    }

    /**
     * What adds up to each pnl() line (user, 2026-11-26): [line name (label before " (") => [[who, amount, note, href]]], from the
     * same queries as pnl(), so a line's records sum to it. Trucks for Hauling, work orders and mechanics for the workshop,
     * days for the kantin, each Biaya Operasional entry and each salary; href opens the record (or its list, where there is no page).
     */
    public function sources(string $company, ?string $code): array
    {
        if (! ($period = $this->period($company, $code))) {
            return [];
        }
        $day = fn ($d) => Carbon::parse($d)->translatedFormat('j M');
        $keep = fn (Collection $rows) => $rows->filter(fn ($r) => abs($r[1]) >= 0.005)->values()->all();
        $link = fn (string $name, array $params) => route($name, ['company' => $company] + $params, false);
        $src = [];

        if ($company === Company::HAULING) {
            $rows = $this->trucks($code);
            $by = fn (callable $v, ?callable $note = null) => $keep($rows->map(fn ($r) => [$r['label'], $v($r), $note ? $note($r) : null, $link('hauling.trucks.show', ['truck' => $r['truck_id'], 'period' => $period->id])]));
            $src = [
                'Pendapatan angkutan' => $by(fn ($r) => $r['income'], fn ($r) => number_format($r['trips']).' rit · '.number_format($r['tonnes'], 1, ',', '.').' ton'),
                'Upah sopir' => $by(fn ($r) => $r['wages'], fn ($r) => number_format($r['trips']).' rit'),
                'Solar' => $by(fn ($r) => $r['fuel'], fn ($r) => number_format($r['fuel_liters'], 0, ',', '.').' L'),
                'Bengkel WSTA' => $by(fn ($r) => $r['wsta']),
                'Bengkel luar' => $by(fn ($r) => $r['workshop'] - $r['wsta']),
                'Biaya lain truk' => $by(fn ($r) => $r['other']),
                'Leasing truk' => $by(fn ($r) => $r['leasing']),
                'Bagian mitra' => $by(fn ($r) => $r['own'] ? 0 : $r['profit'], fn ($r) => $r['partner']),
            ];
        } elseif ($company === Company::WORKSHOP) {
            $orders = $this->doneOrders($period)->with('vehicle.owner', 'contact')->orderBy('date')->orderBy('number')->get();
            $by = fn (string $col) => $keep($orders->map(fn ($o) => [$o->number, (float) $o->$col, trim($day($o->date).' · '.$o->vehicle->label.' · '.$o->contact?->label, ' ·'), $link('workshop.work-orders.show', ['workOrder' => $o->id])]));
            $src = [
                'Penjualan sparepart' => $by('parts_total'), 'Jasa servis' => $by('service_total'), 'HPP sparepart' => $by('cost'),
                'Komisi mekanik' => $keep(Commissions::forPeriod($period)->map(fn ($m) => [$m['mechanic'], $m['share'], number_format($m['service_lines']).' layanan · '.$m['days'].' hari', $link('workshop.commissions.index', ['period' => $period->id])])),
            ];
        } else {
            $days = Report::days($this->companies[$company], $period->starts_on, $period->ends_on);
            $by = fn (string $col, bool $count) => $keep($days->map(fn ($d) => [$day($d['date']), $d[$col], $count ? number_format($d['count']).' transaksi' : null, $link('kantin.sales.index', ['from' => $d['date'], 'until' => $d['date']])]));
            $src = ['Penjualan kantin' => $by('amount', true), 'HPP barang' => $by('hpp', false)];
        }

        if ($company !== Company::HAULING) {
            $costs = OperatingCost::withoutGlobalScopes()->where('company_id', $period->company_id)->orderBy('date')->orderBy('number')
                ->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])->get();
            foreach ($costs->groupBy('kind') as $kind => $group) {
                $src['Biaya operasional · '.OperatingCost::KINDS[$kind]] = $group->map(fn ($c) => [$c->number, $c->amount, trim($day($c->date).' · '.$c->note, ' ·'), $link('shared.costs.index', ['q' => $c->number])])->all();
            }
        }

        $slips = PaySlip::withoutGlobalScopes()->with('contact')->where('period_id', $period->id)->get();
        $unposted = ! $period->paysSalary() ? collect() : Employee::withoutGlobalScopes()->with('contact')->where('company_id', $period->company_id)
            ->whereNotIn('contact_id', $slips->pluck('contact_id'))->whereHas('contact', fn ($q) => $q->where('active', true))->get();
        $src['Gaji karyawan'] = $keep($slips->map(fn ($s) => [$s->contact->label, (float) ($s->base_pay + $s->overtime + $s->bonus), "slip {$s->number}", $link('shared.payroll.index', ['period' => $period->id])])
            ->concat($unposted->map(fn ($e) => [$e->contact->label, (float) $e->base_pay, 'perkiraan gaji pokok, belum diposting', $link('shared.payroll.index', ['period' => $period->id])])));

        return array_filter($src);
    }

    /** Pendapatan − HPP − beban of a pnl() result. */
    public static function profit(?array $pnl): float
    {
        return $pnl ? collect($pnl['pendapatan'])->sum(1) - collect($pnl['hpp'])->sum(1) - collect($pnl['beban'])->sum(1) : 0.0;
    }
}
