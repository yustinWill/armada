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
 * The owner's figures across every company (HL, WS, KT and any second company of a kind). Each company has its own periods;
 * the owner picks one period code (2026-10-P1) and every company reads its period of that code. Methods take a company's
 * code and work by its kind. No company is bound here, so every query filters by company itself. Truck figures come only
 * from TruckProfit, kantin from Kantin\Report.
 */
class Figures
{
    public const NO_SLIP = 'Belum ada slip: tagih manual';

    public const AGES = ['current' => 'Belum jatuh tempo', 'd30' => '1–30 hari', 'd60' => '31–60 hari', 'd90' => '61–90 hari', 'older' => '> 90 hari'];

    /** @var array<string, Company> keyed by code */
    private array $companies;

    public function __construct()
    {
        $this->companies = Company::listed()->get()->keyBy('code')->all();
    }

    public function company(string $code): Company
    {
        return $this->companies[$code];
    }

    /** Every company, kind by kind (HL, WS, KT), oldest first within a kind. */
    public function all(): Collection
    {
        return collect($this->companies)->values();
    }

    /** The codes of the companies of a kind. */
    public function codes(string $kind): array
    {
        return $this->all()->where('kind', $kind)->pluck('code')->all();
    }

    private function kind(string $company): ?string
    {
        return $this->companies[$company]->kind ?? null;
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
        $month = self::isMonth($code) ? Carbon::parse("{$code}-01") : null; // a calendar month: the picker's value is the whole month

        return [
            'choices' => $periods->map(fn (Period $p) => [
                'id' => $p->code, 'name' => $p->name, 'from' => $p->starts_on->toDateString(), 'to' => $p->ends_on->toDateString(),
                'closed' => $p->isLocked(), 'started' => $p->starts_on->lte(BusinessTime::today()), 'current' => $p->code === $newest,
            ])->all(),
            'scope' => $month
                ? ['view' => 'range', 'period' => null, 'from' => $month->toDateString(), 'to' => min($month->copy()->endOfMonth()->toDateString(), BusinessTime::today()->toDateString()), 'label' => $month->translatedFormat('F Y')]
                : ['view' => 'period', 'period' => $code, 'from' => $chosen?->starts_on->toDateString(), 'to' => $chosen?->ends_on->toDateString(),
                    'label' => $chosen ? self::label($chosen) : 'Belum ada periode'],
        ];
    }

    /** The requested code if it exists, else the newest started one. */
    public function periodCode(?string $code): ?string
    {
        $codes = $this->periods()->pluck('value');
        if (self::isMonth($code) && $codes->contains(fn ($c) => str_starts_with($c, "{$code}-P"))) {
            return $code; // a month: the periods inside it (user, 2026-11-26)
        }

        return $codes->contains($code) ? $code : $codes->first();
    }

    /**
     * The periods (or, for a month code, the months) that have started and can be compared, newest first, as select options (user,
     * 2026-11-29: both the one compared and what it is compared with are picked).
     */
    public function comparable(?string $code): Collection
    {
        $periods = Period::withoutGlobalScopes()->where('starts_on', '<=', BusinessTime::today()->toDateString())->orderByDesc('starts_on')->get()->unique('code');
        if (self::isMonth($code)) {
            return $periods->map(fn (Period $p) => substr($p->code, 0, 7))->unique()
                ->map(fn ($m) => ['value' => $m, 'label' => ($name = Carbon::parse("{$m}-01")->translatedFormat('F Y')), 'short' => $name])->values();
        }

        return $periods->map(fn (Period $p) => ['value' => $p->code, 'label' => self::label($p), 'short' => $p->name])->values();
    }

    /** A code of the form 2026-10 (a calendar month) rather than 2026-10-P1 (one period). */
    public static function isMonth(?string $code): bool
    {
        return (bool) preg_match('/^\d{4}-\d{2}$/', (string) $code);
    }

    public function period(string $company, ?string $code): ?Period
    {
        // a company not set up yet simply has no period: its figures are empty instead of an error
        if (! $code || ! isset($this->companies[$company])) {
            return null;
        }

        return self::isMonth($code) ? $this->month($company, $code)
            : Period::withoutGlobalScopes()->where('company_id', $this->companies[$company]->id)->where('code', $code)->first();
    }

    /**
     * A calendar month as one span: not saved, from the first start to the last end of the company's periods in it, with those real
     * periods as the `parts` relation. Figures that read by date work on it as they are; the ones kept per period (commissions,
     * salaries) add up the parts.
     */
    private function month(string $company, string $month): ?Period
    {
        $parts = Period::withoutGlobalScopes()->where('company_id', $this->companies[$company]->id)->where('code', 'like', "{$month}-P%")->orderBy('starts_on')->get();

        return $parts->isEmpty() ? null : (new Period([
            'company_id' => $this->companies[$company]->id, 'code' => $month, 'name' => Carbon::parse("{$month}-01")->translatedFormat('F Y'),
            'starts_on' => $parts->first()->starts_on->toDateString(), 'ends_on' => $parts->last()->ends_on->toDateString(),
        ]))->setRelation('parts', $parts);
    }

    /** The real periods behind a period (itself) or a month (its periods). */
    public static function parts(Period $period): Collection
    {
        return $period->relationLoaded('parts') ? $period->getRelation('parts') : collect([$period]);
    }

    /** What a company's page takes to open the same span: ?period=<id>, or for a month ?view=range&from=&to=. */
    public function query(string $company, ?string $code): array
    {
        $period = $this->period($company, $code);

        return ! $period ? [] : ($period->id ? ['period' => $period->id] : ['view' => 'range', 'from' => $period->starts_on->toDateString(), 'to' => $period->ends_on->toDateString()]);
    }

    /** Payroll::cost summed over the real periods of a period or month. */
    private function payroll(Period $period): array
    {
        $sum = ['posted' => 0.0, 'estimate' => 0.0, 'total' => 0.0];
        foreach (self::parts($period) as $part) {
            foreach (Payroll::cost($part) as $key => $value) {
                $sum[$key] += $value;
            }
        }

        return $sum;
    }

    public static function label(Period $p): string
    {
        return "{$p->name} · {$p->starts_on->translatedFormat('j M')}–{$p->ends_on->translatedFormat('j M Y')}";
    }

    /** TruckProfit rows of a Hauling company's period with this code. */
    public function trucks(string $company, ?string $code): Collection
    {
        $period = $this->period($company, $code);

        return $period ? TruckProfit::forPeriod($period) : collect();
    }

    /**
     * Per truck over every started HL period: profit per period (oldest first), lifetime, and the trend between the last
     * two finished periods (the running one is still filling up). No keep/sell verdict: the owner judges (user, 2026-11-13).
     */
    public function truckLifetime(string $company): Collection
    {
        $today = BusinessTime::today()->toDateString();
        $periods = Period::withoutGlobalScopes()->where('company_id', $this->companies[$company]->id)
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

    /** Hauling trucks with an open work order in any Bengkel now, by truck code: its cost reaches the truck only once the work order is billed. */
    public function inWorkshop(): array
    {
        return WorkOrder::withoutGlobalScopes()->whereIn('company_id', $this->all()->where('kind', Company::WORKSHOP)->pluck('id'))->whereNull('out_at')
            ->with(['vehicle' => fn ($q) => $q->withoutGlobalScopes()])->orderBy('in_at')->get()
            ->filter(fn (WorkOrder $wo) => $wo->vehicle?->type === 'internal')
            ->mapWithKeys(fn (WorkOrder $wo) => [$wo->vehicle->code => ['number' => $wo->number, 'since' => BusinessTime::day($wo->in_at, 'j M'), 'total' => (float) $wo->total]])->all();
    }

    /** The workshop's finished jobs of a period (no Lark opening balances): what its sales, HPP and Laba Rugi lines add up. */
    private function doneOrders(Period $period)
    {
        return WorkOrder::withoutGlobalScopes()->where('company_id', $period->company_id)->whereNotNull('out_at')->whereNull('source')
            ->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()]);
    }

    /** A Bengkel in its period of this code: finished work orders, part HPP, commission, what it billed to Hauling. */
    public function workshop(string $company, ?string $code): ?array
    {
        $period = $this->period($company, $code);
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
            'commission' => (float) self::parts($period)->sum(fn (Period $p) => Commissions::forPeriod($p)->sum('share')),
            'toHauling' => $this->billed($period),
            'zeroLines' => (clone $zero)->count(), 'zeroSales' => (float) (clone $zero)->sum('amount'),
            'open' => WorkOrder::withoutGlobalScopes()->where('company_id', $period->company_id)->whereNull('out_at')->count(),
        ];
    }

    /**
     * Bengkel jobs billed to Hauling in each Hauling company's period of this code: Bengkel revenue = Hauling cost, eliminated
     * in the combined P&L.
     */
    public function intercompany(?string $code): float
    {
        return collect($this->codes(Company::HAULING))->sum(fn ($co) => ($period = $this->period($co, $code)) ? $this->billed($period) : 0.0);
    }

    /**
     * Bengkel bills dated in a period: for a Hauling company what its trucks were billed (its "Bengkel internal" cost), for a Bengkel
     * what it billed to every Hauling.
     */
    private function billed(Period $period): float
    {
        $bills = Expense::withoutGlobalScopes()->whereNotNull('work_order_id')->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()]);
        $this->kind($this->codeOf($period)) === Company::HAULING
            ? $bills->where('company_id', $period->company_id)
            : $bills->whereIn('work_order_id', WorkOrder::withoutGlobalScopes()->where('company_id', $period->company_id)->select('id'));

        return (float) $bills->sum('amount');
    }

    private function codeOf(Period $period): string
    {
        return collect($this->companies)->firstWhere('id', $period->company_id)->code;
    }

    /** A Kantin in its period of this code: Kantin\Report totals (cashier + sheet day totals). */
    public function kantin(string $company, ?string $code): ?array
    {
        $period = $this->period($company, $code);

        return $period ? ['period' => self::label($period)] + Report::total(Report::days($this->companies[$company], $period->starts_on, $period->ends_on)) : null;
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
            'age' => self::age($late),
            'ic' => $ic, 'note' => $note,
        ];
        $code = $this->all()->pluck('code', 'id');
        $ids = fn (string $kind) => $this->all()->where('kind', $kind)->pluck('id');
        $hl = Invoice::withoutGlobalScopes()->whereIn('company_id', $ids(Company::HAULING))->with('customer')->withSum('payments', 'amount')->get()
            ->filter(fn (Invoice $i) => $i->balance() > 0)
            ->map(fn (Invoice $i) => $row($code[$i->company_id], $i->customer->label, $i->number, $i->date, $i->due_on, $i->amount, $i->paid()));
        $ws = WorkOrder::withoutGlobalScopes()->whereIn('company_id', $ids(Company::WORKSHOP))->with(['vehicle' => fn ($q) => $q->withoutGlobalScopes()])->unpaid()->get()
            ->map(fn (WorkOrder $wo) => $row($code[$wo->company_id], $wo->bill_to, $wo->number, $wo->date, $wo->due_on, $wo->total, (float) $wo->paid, $wo->contact_id === null, "Kendaraan {$wo->vehicle->code}"));
        // a kantin credit sale has no terms: it is due the day it is made
        $kt = Sale::withoutGlobalScopes()->whereIn('company_id', $ids(Company::KANTIN))->where('payment', 'credit')->whereNull('paid_at')->with('contact')->get()
            ->map(fn (Sale $s) => $row($code[$s->company_id], $s->contact?->label ?? 'Umum', $s->number, $s->date, $s->date, $s->total, 0.0));

        return $hl->concat($ws)->concat($kt)->sortByDesc('late')->values();
    }

    /** The aging bucket (a key of AGES) of a document that is `$late` days past its due date. */
    public static function age(int $late): string
    {
        return match (true) {
            $late <= 0 => 'current', $late <= 30 => 'd30', $late <= 60 => 'd60', $late <= 90 => 'd90', default => 'older'
        };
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
        if ($pnl && $this->kind($company) !== Company::HAULING && ($period = $this->period($company, $code))) {
            array_push($pnl['beban'], ...OperatingCost::forPeriod($period)); // Hauling's costs are per truck (Biaya Lain), already in operating()
        }
        if ($pnl && ($period = $this->period($company, $code)) && ($pay = $this->payroll($period))['total'] > 0) {
            $pnl['beban'][] = [$pay['estimate'] > 0 ? 'Gaji karyawan (termasuk perkiraan gaji pokok Rp '.number_format($pay['estimate'], 0, ',', '.').' yang belum diposting)' : 'Gaji karyawan', $pay['total']];
        }

        return $pnl;
    }

    /** pnl() before staff salaries (App\Services\Payroll::cost). */
    private function operating(string $company, ?string $code): ?array
    {
        if ($this->kind($company) === Company::HAULING) {
            if (! $this->period($company, $code)) {
                return null;
            }
            $rows = $this->trucks($company, $code);

            return [
                'pendapatan' => [['Pendapatan angkutan', $rows->sum('income')]],
                'hpp' => [['Upah sopir', $rows->sum('wages')], ['Solar', $rows->sum('fuel')], ['Bengkel internal', $rows->sum('wsta')], ['Bengkel luar', $rows->sum('workshop') - $rows->sum('wsta')], ['Biaya lain truk', $rows->sum('other')]],
                'beban' => [['Leasing truk', $rows->sum('leasing')], ['Bagian mitra (laba truk mitra)', $rows->where('own', false)->sum('profit')]],
            ];
        }
        if ($this->kind($company) === Company::WORKSHOP) {
            $w = $this->workshop($company, $code);

            return $w ? [
                'pendapatan' => [['Penjualan sparepart', $w['parts']], ['Jasa servis', $w['services']]],
                'hpp' => [['HPP sparepart', $w['hpp']]],
                'beban' => [['Komisi mekanik', $w['commission']]],
            ] : null;
        }
        $k = $this->kantin($company, $code);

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
        $parts = self::parts($period);
        $inScope = $this->query($company, $code); // the same span on the page it opens
        $last = $parts->last()->id; // the pages kept per period (Gaji, Komisi) open the month's last
        $src = [];

        if ($this->kind($company) === Company::HAULING) {
            $rows = $this->trucks($company, $code);
            $by = fn (callable $v, ?callable $note = null) => $keep($rows->map(fn ($r) => [$r['label'], $v($r), $note ? $note($r) : null, $link('hauling.trucks.show', ['truck' => $r['truck_id']] + $inScope)]));
            $src = [
                'Pendapatan angkutan' => $by(fn ($r) => $r['income'], fn ($r) => number_format($r['trips']).' rit · '.number_format($r['tonnes'], 1, ',', '.').' ton'),
                'Upah sopir' => $by(fn ($r) => $r['wages'], fn ($r) => number_format($r['trips']).' rit'),
                'Solar' => $by(fn ($r) => $r['fuel'], fn ($r) => number_format($r['fuel_liters'], 0, ',', '.').' L'),
                'Bengkel internal' => $by(fn ($r) => $r['wsta']),
                'Bengkel luar' => $by(fn ($r) => $r['workshop'] - $r['wsta']),
                'Biaya lain truk' => $by(fn ($r) => $r['other']),
                'Leasing truk' => $by(fn ($r) => $r['leasing']),
                'Bagian mitra' => $by(fn ($r) => $r['own'] ? 0 : $r['profit'], fn ($r) => $r['partner']),
            ];
        } elseif ($this->kind($company) === Company::WORKSHOP) {
            $orders = $this->doneOrders($period)->with('vehicle.owner', 'contact')->orderBy('date')->orderBy('number')->get();
            $by = fn (string $col) => $keep($orders->map(fn ($o) => [$o->number, (float) $o->$col, trim($day($o->date).' · '.$o->vehicle->label.' · '.$o->contact?->label, ' ·'), $link('workshop.work-orders.show', ['workOrder' => $o->id])]));
            $src = [
                'Penjualan sparepart' => $by('parts_total'), 'Jasa servis' => $by('service_total'), 'HPP sparepart' => $by('cost'),
                'Komisi mekanik' => $keep($parts->flatMap(fn (Period $part) => Commissions::forPeriod($part)->values())->groupBy('mechanic')
                    ->map(fn ($g) => [$g->first()['mechanic'], $g->sum('share'), number_format($g->sum('service_lines')).' layanan · '.$g->sum('days').' hari', $link('workshop.commissions.index', ['period' => $last])])->values()),
            ];
        } else {
            $days = Report::days($this->companies[$company], $period->starts_on, $period->ends_on);
            $by = fn (string $col, bool $count) => $keep($days->map(fn ($d) => [$day($d['date']), $d[$col], $count ? number_format($d['count']).' transaksi' : null, $link('kantin.sales.index', ['from' => $d['date'], 'until' => $d['date']])]));
            $src = ['Penjualan kantin' => $by('amount', true), 'HPP barang' => $by('hpp', false)];
        }

        if ($this->kind($company) !== Company::HAULING) {
            $costs = OperatingCost::withoutGlobalScopes()->where('company_id', $period->company_id)->orderBy('date')->orderBy('number')
                ->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])->get();
            foreach ($costs->groupBy('kind') as $kind => $group) {
                $src['Biaya operasional · '.OperatingCost::KINDS[$kind]] = $group->map(fn ($c) => [$c->number, $c->amount, trim($day($c->date).' · '.$c->note, ' ·'), $link('shared.costs.index', ['q' => $c->number])])->all();
            }
        }

        // salaries: each real period's posted slips and the unposted staff's base pay, one line per person over the month
        $salary = collect();
        foreach ($parts as $part) {
            $slips = PaySlip::withoutGlobalScopes()->with('contact')->where('period_id', $part->id)->get();
            $unposted = ! $part->paysSalary() ? collect() : Employee::withoutGlobalScopes()->with('contact')->where('company_id', $part->company_id)
                ->whereNotIn('contact_id', $slips->pluck('contact_id'))->whereHas('contact', fn ($q) => $q->where('active', true))->get();
            $salary = $salary->concat($slips->map(fn ($s) => [$s->contact->label, (float) ($s->base_pay + $s->overtime + $s->bonus), "slip {$s->number}"]))
                ->concat($unposted->map(fn ($e) => [$e->contact->label, (float) $e->base_pay, 'perkiraan gaji pokok, belum diposting']));
        }
        $src['Gaji karyawan'] = $keep($salary->groupBy(0)->map(fn ($g) => [$g->first()[0], $g->sum(1), $g->pluck(2)->unique()->implode(' · '), $link('shared.payroll.index', ['period' => $last])])->values());

        return array_filter($src);
    }

    /** Pendapatan − HPP − beban of a pnl() result. */
    public static function profit(?array $pnl): float
    {
        return $pnl ? collect($pnl['pendapatan'])->sum(1) - collect($pnl['hpp'])->sum(1) - collect($pnl['beban'])->sum(1) : 0.0;
    }
}
