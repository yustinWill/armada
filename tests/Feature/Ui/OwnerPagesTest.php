<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Hauling\Invoice;
use App\Models\Period;
use App\Models\User;
use App\Services\Hauling\Productivity;
use App\Services\Hauling\TruckProfit;
use App\Services\Kantin\Report;
use App\Support\BusinessTime;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** The owner's /pemilik pages: owner only, and every figure equals its source (TruckProfit, Productivity, Kantin\Report, the documents). */
class OwnerPagesTest extends TestCase
{
    use RefreshDatabase;

    private const PAGES = ['' => 'index', 'truk' => 'trucks', 'sopir' => 'drivers', 'rute' => 'routes', 'bengkel' => 'workshop',
        'kantin' => 'kantin', 'piutang' => 'receivables', 'potongan' => 'deductions', 'laba-rugi' => 'profit', 'riwayat' => 'history'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        Carbon::setTestNow('2026-10-30 10:00');
    }

    /** JSON drops the .0 of a float, so money compares within a cent. */
    private static function eq(float $expected): \Closure
    {
        return fn ($v) => abs($v - $expected) < 0.01;
    }

    private function asOwner(): static
    {
        return $this->actingAs(User::where('email', 'owner@armada.test')->first());
    }

    private function period(string $company, string $code): Period
    {
        return Period::where('company_id', Company::where('code', $company)->value('id'))->where('code', $code)->sole();
    }

    public function test_only_the_owner_opens_the_owner_pages(): void
    {
        foreach (['hauling', 'bengkel', 'kantin'] as $admin) {
            $this->actingAs(User::where('email', "{$admin}@armada.test")->first());
            foreach (array_keys(self::PAGES) as $path) {
                $this->get("/pemilik/{$path}")->assertForbidden();
            }
        }
        auth()->logout();
        $this->get('/pemilik')->assertRedirect('/masuk');

        $this->asOwner();
        foreach (self::PAGES as $path => $page) {
            $this->get("/pemilik/{$path}")->assertOk()->assertInertia(fn (Page $p) => $p->component("owner/{$page}")
                ->where('company', null)->where('period', '2026-10-P2')->where('nav.0.items.0.href', route('owner.index'))->has('nav', 5));
        }
    }

    /** The visuals of Ringkasan show the page's own figures (user, 2026-11-24). */
    public function test_ringkasans_charts_tie_to_its_figures(): void
    {
        $props = $this->asOwner()->get('/pemilik?periode=2026-09-P2')->assertOk()->viewData('page')['props'];
        $co = collect($props['perCompany'])->keyBy('code');
        $point = collect($props['trend'])->where('picked', true)->sole();
        foreach (['HL', 'WS', 'KT'] as $code) {
            $this->assertEqualsWithDelta($co[$code]['sales'], $point['sales'][$code], 0.01, "{$code} sales");
            $this->assertEqualsWithDelta($co[$code]['margin'], $point['margin'][$code], 0.01, "{$code} margin");
            $this->assertEqualsWithDelta($co[$code]['receivable'], collect($props['aging'])->firstWhere('code', $code)['current']
                + collect($props['aging'])->where('code', $code)->sum(fn ($r) => $r['d30'] + $r['d60'] + $r['d90'] + $r['older']), 0.01, "{$code} aging");
        }
        $this->assertSame('2026-09-P2', collect($props['trend'])->last()['code'], 'the trend ends on the period picked');
        $this->assertEqualsWithDelta($co['HL']['margin'], collect($props['fleet'])->sum('profit'), 0.01);
        // the truck rows' days are the fleet's days, and a jalan day is one of Laba per Truk's active days
        foreach (['trip', 'workshop', 'idle'] as $day) {
            $this->assertSame(collect($props['fleet'])->sum("days.{$day}"), collect($props['fleetDays'])->sum($day), $day);
        }
        $profit = TruckProfit::forPeriod($this->period(Company::HAULING, '2026-09-P2'));
        $this->assertSame($profit->sum('active_days'), collect($props['fleetDays'])->sum('trip'));
    }

    public function test_hauling_figures_come_from_truck_profit_and_productivity(): void
    {
        $period = $this->period(Company::HAULING, '2026-09-P2');
        $trucks = TruckProfit::forPeriod($period);
        $this->assertGreaterThan(0, $trucks->count());

        $this->asOwner()->get('/pemilik?periode=2026-09-P2')->assertInertia(fn (Page $p) => $p->where('period', '2026-09-P2')
            ->where('perCompany.0.code', 'HL')->where('perCompany.0.sales', self::eq($trucks->sum('income')))->where('perCompany.0.margin', self::eq($trucks->sum('profit')))
            ->where('hauling.trips', $trucks->sum('trips'))->has('lossTrucks', $trucks->where('profit', '<', 0)->count()));

        $this->get('/pemilik/truk?periode=2026-09-P2')->assertInertia(fn (Page $p) => $p->has('rows', $trucks->count())
            ->where('tripsByTruck', fn ($t) => collect($t)->map(fn ($trips) => count($trips))->all() == $trucks->where('trips', '>', 0)->map->trips->all()) // the drill-down's trips = the row's Rit
            ->where('rows', fn ($rows) => collect($rows)->pluck('profit', 'truck_id')->all() == $trucks->pluck('profit', 'truck_id')->all())
            // lifetime = the sum of every period's TruckProfit
            ->where('lifetime', fn ($rows) => collect($rows)->every(fn ($r) => abs($r['lifetime'] - collect(['2026-09-P2', '2026-10-P1', '2026-10-P2'])
                ->sum(fn ($code) => TruckProfit::forPeriod($this->period(Company::HAULING, $code))[$r['truck_id']]['profit'] ?? 0)) < 0.01))
            // Tren: the last two finished periods only, never the running one; no keep/sell verdict (user, 2026-11-13)
            ->where('lifetime', function ($rows) {
                $p = fn ($code) => $this->period(Company::HAULING, $code);
                $finished = collect(['2026-09-P2', '2026-10-P1', '2026-10-P2'])->filter(fn ($code) => $p($code)->ends_on->toDateString() < BusinessTime::today()->toDateString())->values();
                $profit = fn ($code, $id) => TruckProfit::forPeriod($p($code))[$id]['profit'] ?? 0;

                return collect($rows)->every(fn ($r) => ! isset($r['signal']) && ($finished->count() > 1
                    ? abs($r['trend'] - ($profit($finished->last(), $r['truck_id']) - $profit($finished[$finished->count() - 2], $r['truck_id']))) < 0.01
                    : $r['trend'] === null));
            }));

        $drivers = Productivity::byDriver($period);
        $this->get('/pemilik/sopir?periode=2026-09-P2')->assertInertia(fn (Page $p) => $p->has('rows', $drivers->count())
            ->where('rows.0.driver', $drivers->first()['driver'])->where('rows.0.tonnes', self::eq($drivers->first()['tonnes'])));
        $routes = Productivity::byRoute($period);
        $this->get('/pemilik/rute?periode=2026-09-P2')->assertInertia(fn (Page $p) => $p->has('rows', $routes->count())
            ->where('rows.0.route', $routes->first()['route'])->where('rows.0.income', self::eq($routes->first()['income'])));
    }

    public function test_workshop_kantin_and_the_profit_and_loss_match_their_sources(): void
    {
        $kt = Company::where('code', Company::KANTIN)->first();
        $p = $this->period(Company::KANTIN, '2026-09-P2');
        $kantin = Report::total(Report::days($kt, $p->starts_on, $p->ends_on));
        $this->assertSame(4002000.0, $kantin['amount']); // the sample's Sep P2 sheet

        $this->asOwner()->get('/pemilik/kantin?periode=2026-09-P2')->assertInertia(fn (Page $page) => $page
            ->where('summary.amount', self::eq($kantin['amount']))->where('summary.margin', self::eq($kantin['margin'])));
        $this->get('/pemilik/bengkel?periode=2026-09-P2')->assertInertia(fn (Page $page) => $page
            ->where('summary.sales', self::eq(55024500))->where('summary.toHauling', self::eq(55024500))->where('summary.margin', self::eq(55024500 - 11728884)));

        $hl = TruckProfit::forPeriod($this->period(Company::HAULING, '2026-09-P2'));
        $this->get('/pemilik/laba-rugi?periode=2026-09-P2')->assertInertia(fn (Page $page) => $page->where('period', '2026-09-P2')
            ->where('perCompany.0.pnl.pendapatan.0.1', self::eq($hl->sum('income')))
            // HL keeps its own trucks' profit: income − costs − leasing − the partner trucks' profit
            ->where('perCompany.0.pnl', fn ($pnl) => abs(collect($pnl['pendapatan'])->sum(1) - collect($pnl['hpp'])->sum(1) - collect($pnl['beban'])->sum(1)
                - $hl->where('own', true)->sum('profit')) < 0.01)
            ->where('perCompany.2.pnl.pendapatan.0.1', self::eq($kantin['amount']))
            ->where('intercompany', self::eq(55024500)));
    }

    public function test_receivables_and_the_potong_ledger_cover_every_company(): void
    {
        $invoice = Invoice::withoutGlobalScopes()->withSum('payments', 'amount')->get()->first(fn ($i) => $i->balance() > 0);
        $driver = Contact::role('driver')->first();
        Deduction::create(['company_id' => Company::where('code', Company::KANTIN)->value('id'), 'contact_id' => $driver->id,
            'date' => '2026-10-20', 'amount' => 12500, 'source' => 'kantin_sale', 'note' => 'uji']);
        $open = Deduction::open()->sum('amount');

        $this->asOwner()->get('/pemilik/piutang')->assertInertia(fn (Page $p) => $p
            ->where('rows', fn ($rows) => collect($rows)->contains(fn ($r) => $r['doc'] === $invoice->number && $r['company'] === 'HL' && $r['open'] == $invoice->balance()))
            ->where('rows', fn ($rows) => collect($rows)->pluck('company')->unique()->sort()->values()->all() === ['HL', 'KT', 'WS']));

        $this->get('/pemilik/potongan')->assertInertia(fn (Page $p) => $p
            ->where('rows', fn ($rows) => abs(collect($rows)->sum('amount') - $open) < 0.01)
            ->where('rows', fn ($rows) => collect($rows)->firstWhere('note', 'uji')['nets'] === 'Slip sopir · Hauling'));

        $this->get('/pemilik')->assertInertia(fn (Page $p) => $p->where('perCompany.2.potong', fn ($v) => $v >= 12500));
    }
}
