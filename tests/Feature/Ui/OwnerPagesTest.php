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
use App\Services\Payroll;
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

    private const PAGES = ['' => 'index', 'piutang' => 'receivables', 'potongan' => 'deductions', 'laba-rugi' => 'profit', 'riwayat' => 'history'];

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
        // with no ?periode or ?bulan, the owner pages open on the month of the newest period (user, 2026-12-19)
        foreach (self::PAGES as $path => $page) {
            $this->get("/pemilik/{$path}")->assertOk()->assertInertia(fn (Page $p) => $p->component("owner/{$page}")
                ->where('company', null)->where('period', '2026-10')->where('nav.0.items.0.href', route('owner.index'))->has('nav', 5));
        }
    }

    /** "Dibanding periode lalu" is what the period before shows on its own page: same sales, same laba, per company. */
    public function test_ringkasan_compares_with_the_period_before(): void
    {
        $sales = fn (array $companies, string $key) => collect($companies)->mapWithKeys(fn ($c, $k) => [is_int($k) ? $c['code'] : $k => round($c[$key], 2)])->all();
        $page = fn (string $query) => $this->asOwner()->get("/pemilik?{$query}")->assertOk()->viewData('page')['props'];

        $now = $page('periode=2026-10-P2');
        $then = $page('periode=2026-10-P1');
        $this->assertSame('2026-10-P2', $now['versus']['base']['code'], 'the period looked at is the picked one unless another is chosen');
        $this->assertSame($sales($now['perCompany'], 'sales'), $sales($now['versus']['base']['companies'], 'sales'));
        $this->assertSame(['2026-10-P1'], array_column($now['versus']['items'], 'code'), 'compared with the period just before, unless others are picked');
        $this->assertSame($sales($then['perCompany'], 'sales'), $sales($now['versus']['items'][0]['companies'], 'sales'));
        $this->assertSame($sales($then['perCompany'], 'margin'), $sales($now['versus']['items'][0]['companies'], 'margin'));

        // several at once, each its own period's figures; the base itself and a code that is not a period are ignored
        $many = $page('periode=2026-10-P2&banding=2026-09-P2,2026-10-P2,2026-10-P1,nope')['versus'];
        $this->assertSame(['2026-10-P1', '2026-09-P2'], array_column($many['items'], 'code'), 'newest first');
        $this->assertSame($sales($page('periode=2026-09-P2')['perCompany'], 'sales'), $sales($many['items'][1]['companies'], 'sales'));

        // another period as the base: its own figures, and by default the one just before it
        $old = $page('periode=2026-10-P2&dasar=2026-10-P1')['versus'];
        $this->assertSame('2026-10-P1', $old['base']['code']);
        $this->assertSame($sales($then['perCompany'], 'sales'), $sales($old['base']['companies'], 'sales'));
        $this->assertSame(['2026-09-P2'], array_column($old['items'], 'code'));
        $this->assertSame(['2026-10-P1'], array_column($page('periode=2026-10-P2&dasar=2026-09-P2')['versus']['items'], 'code'), 'the oldest has nothing before: it is compared with the one after');
        $this->assertSame('2026-09-P2', $page('periode=2026-10-P2&dasar=2026-09-P2')['versus']['base']['code']);
        $this->assertNotContains('2026-10-P2', array_column($page('periode=2026-10-P2&dasar=2026-10-P2&banding=2026-10-P2')['versus']['items'], 'code'));

        $this->assertSame($sales($page('bulan=2026-09')['perCompany'], 'sales'), $sales($page('bulan=2026-10')['versus']['items'][0]['companies'], 'sales'), 'a month against the month before');
        $this->assertSame(['2026-10', '2026-09'], array_column($page('bulan=2026-10')['versus']['choices'], 'value'), 'a month is compared with months');
    }

    /** The visuals of Ringkasan show the page's own figures (user, 2026-11-24). */
    public function test_ringkasans_charts_tie_to_its_figures(): void
    {
        $props = $this->asOwner()->get('/pemilik?periode=2026-09-P2')->assertOk()->viewData('page')['props'];
        $co = collect($props['perCompany'])->keyBy('code');
        foreach (['HL', 'WS', 'KT'] as $code) {
            $this->assertEqualsWithDelta($co[$code]['receivable'], collect($props['aging'])->firstWhere('code', $code)['current']
                + collect($props['aging'])->where('code', $code)->sum(fn ($r) => $r['d30'] + $r['d60'] + $r['d90'] + $r['older']), 0.01, "{$code} aging");
        }
        $this->assertEqualsWithDelta(collect($props['fleet'])->sum('income'), collect($props['customers'])->sum('income'), 0.01, 'the customers split the trucks\' income');
        $this->assertSame(collect($props['customers'])->pluck('income')->sortDesc()->values()->all(), collect($props['customers'])->pluck('income')->values()->all(), 'biggest first');
        $this->assertArrayNotHasKey('trend', $props, 'the page shows the picked period only, no other periods');
        $this->assertEqualsWithDelta($co['HL']['margin'], collect($props['fleet'])->sum('profit'), 0.01);
        $this->assertSame((int) collect($props['fleet'])->sum('trips'), (int) collect($props['fleetDays'])->sum('rit'), 'the rit of each day add up to the rit of the trucks');
        // Tren rit's headline: the busiest day's rit is the tallest bar, and its customer made part of them (user, 2026-11-30)
        $peak = $props['ritPeak'];
        $this->assertSame(collect($props['fleetDays'])->max('rit'), $peak['rit'], 'the busiest day is the tallest bar');
        $this->assertGreaterThan(0, $peak['customerRit']);
        $this->assertLessThanOrEqual($peak['rit'], $peak['customerRit']);
        $this->assertNotEmpty($peak['customer']);
        // and the routes run most (user, 2026-12-07: counts, not a weekday average): most rit first, within the period's rit
        $routes = collect($props['topRoutes']);
        $this->assertNotEmpty($routes);
        $this->assertLessThanOrEqual(3, $routes->count());
        $this->assertSame($routes->pluck('rit')->sortDesc()->values()->all(), $routes->pluck('rit')->all(), 'most rit first');
        $this->assertLessThanOrEqual(collect($props['customers'])->sum('trips'), $routes->sum('rit'));
        $this->assertSame((int) collect($props['fleetDays'])->sum('rit'), collect($props['customers'])->sum('trips'), 'the customers split the period\'s rit');
        $this->assertNotEmpty($routes[0]['customer']);
        $this->assertGreaterThan(0, $routes[0]['trucks']);
        // the cost breakdown adds up to the chart's Biaya (pendapatan − laba), biggest line first
        $this->assertEqualsWithDelta(collect($props['perCompany'])->sum('sales') - collect($props['perCompany'])->sum('margin'), collect($props['costs'])->sum('amount'), 1, 'the cost lines are the chart Biaya');
        $this->assertSame(collect($props['costs'])->pluck('amount')->sortDesc()->values()->all(), collect($props['costs'])->pluck('amount')->values()->all());
        // a click on a day opens its trips and workshop trucks: they are the day's rit and workshop count
        $detail = (array) $props['dayDetail'];
        foreach ($props['fleetDays'] as $day) {
            $of = $detail[$day['date']] ?? [];
            $this->assertCount($day['rit'], $of['trips'] ?? [], "{$day['date']}: the trips opened are the rit counted");
            $this->assertGreaterThanOrEqual($day['workshop'], count($of['workshop'] ?? []), "{$day['date']}: every truck counted in the workshop is listed");
            foreach ($of['trips'] ?? [] as $trip) {
                $this->assertNotEmpty($trip['truck']);
                $this->assertNotEmpty($trip['driver'], "{$trip['number']} has its driver");
            }
        }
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

        // the trucks, drivers and routes are Hauling's pages (user, 2026-11-26): the owner opens them there
        $this->get("/HL/status-truk?period={$period->id}")->assertInertia(fn (Page $p) => $p->has('profit.rows', $trucks->count())
            ->where('profit.tripsByTruck', fn ($t) => collect($t)->map(fn ($trips) => count($trips))->all() == $trucks->where('trips', '>', 0)->map->trips->all()) // the drill-down's trips = the row's Rit
            ->where('profit.rows', fn ($rows) => collect($rows)->pluck('profit', 'truck_id')->all() == $trucks->pluck('profit', 'truck_id')->all())
            // lifetime = the sum of every period's TruckProfit
            ->where('profit.lifetime', fn ($rows) => collect($rows)->every(fn ($r) => abs($r['lifetime'] - collect(['2026-09-P2', '2026-10-P1', '2026-10-P2'])
                ->sum(fn ($code) => TruckProfit::forPeriod($this->period(Company::HAULING, $code))[$r['truck_id']]['profit'] ?? 0)) < 0.01))
            // Tren: the last two finished periods only, never the running one; no keep/sell verdict (user, 2026-11-13)
            ->where('profit.lifetime', function ($rows) {
                $p = fn ($code) => $this->period(Company::HAULING, $code);
                $finished = collect(['2026-09-P2', '2026-10-P1', '2026-10-P2'])->filter(fn ($code) => $p($code)->ends_on->toDateString() < BusinessTime::today()->toDateString())->values();
                $profit = fn ($code, $id) => TruckProfit::forPeriod($p($code))[$id]['profit'] ?? 0;

                return collect($rows)->every(fn ($r) => ! isset($r['signal']) && ($finished->count() > 1
                    ? abs($r['trend'] - ($profit($finished->last(), $r['truck_id']) - $profit($finished[$finished->count() - 2], $r['truck_id']))) < 0.01
                    : $r['trend'] === null));
            }));

        $drivers = Productivity::byDriver($period);
        $this->get("/HL/laporan/sopir?period={$period->id}")->assertInertia(fn (Page $p) => $p->has('rows', $drivers->count())
            ->where('rows.0.driver', $drivers->first()['driver'])->where('rows.0.tonnes', self::eq($drivers->first()['tonnes'])));
        $routes = Productivity::byRoute($period);
        $this->get("/HL/laporan/rute?period={$period->id}")->assertInertia(fn (Page $p) => $p->has('rows', $routes->count())
            ->where('rows.0.route', $routes->first()['route'])->where('rows.0.income', self::eq($routes->first()['income'])));
    }

    public function test_workshop_kantin_and_the_profit_and_loss_match_their_sources(): void
    {
        $kt = Company::where('code', Company::KANTIN)->first();
        $p = $this->period(Company::KANTIN, '2026-09-P2');
        $kantin = Report::total(Report::days($kt, $p->starts_on, $p->ends_on));
        $this->assertSame(4002000.0, $kantin['amount']); // the sample's Sep P2 sheet

        // Bengkel and Kantin are the companies' own pages (user, 2026-11-26): Ringkasan's figures and their Dasbor agree with the sources
        $ws = $this->period(Company::WORKSHOP, '2026-09-P2'); // before a request binds another company
        $hl = TruckProfit::forPeriod($this->period(Company::HAULING, '2026-09-P2'));
        $salaries = Payroll::cost($this->period(Company::HAULING, '2026-09-P2'))['total'];
        $this->asOwner()->get('/pemilik?periode=2026-09-P2')->assertInertia(fn (Page $page) => $page
            ->where('perCompany.2.sales', self::eq($kantin['amount']))->where('perCompany.2.margin', self::eq($kantin['margin']))
            ->where('perCompany.1.sales', self::eq(55024500))->where('perCompany.1.margin', self::eq(55024500 - 11728884))
            ->where('scopeQuery.WS.period', $ws->id));
        $this->get("/KT?period={$p->id}")->assertInertia(fn (Page $page) => $page
            ->where('sum.amount', self::eq($kantin['amount']))->where('sum.margin', self::eq($kantin['margin'])));
        $this->get("/WS?period={$ws->id}")->assertInertia(fn (Page $page) => $page
            ->where('kpis.sales', self::eq(55024500))->where('kpis.toHauling', self::eq(55024500)));

        $this->get('/pemilik/laba-rugi?periode=2026-09-P2')->assertInertia(fn (Page $page) => $page->where('period', '2026-09-P2')
            ->where('perCompany.0.pnl.pendapatan.0.1', self::eq($hl->sum('income')))
            // HL keeps its own trucks' profit less its office salaries: income − costs − leasing − the partner trucks' profit − gaji
            ->where('perCompany.0.pnl', fn ($pnl) => abs(collect($pnl['pendapatan'])->sum(1) - collect($pnl['hpp'])->sum(1) - collect($pnl['beban'])->sum(1)
                - ($hl->where('own', true)->sum('profit') - $salaries)) < 0.01)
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
