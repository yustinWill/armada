<?php

namespace Tests\Feature\Ui;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Page;
use Tests\Feature\Hauling\HaulingFixture;
use Tests\TestCase;

/** The hauling Dasbor's scope: one period (default the current one), all time, or a date range; "right now" figures ignore it. */
class HaulingDashboardTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-10-20 08:00');
        $this->world();
        $this->trip($this->own, '2026-09-10');      // Sep: 2.000.000 income each
        $this->trip($this->own, '2026-09-11');
        $this->trip($this->partnerTruck, '2026-10-05'); // Okt
        $user = User::create(['name' => 'Kepala', 'email' => 'h@test', 'password' => 'x']);
        $user->companies()->attach($this->hl, ['role' => 'kepala']);
        $this->actingAs($user);
    }

    public function test_laba_is_only_for_roles_with_reports(): void
    {
        $sep = "?period={$this->sep->id}";
        $this->get("/HL{$sep}")->assertInertia(fn (Page $p) => $p->whereNot('kpis.profit', null)->whereNot('money', null)->whereNot('truckProfit', null));
        $this->get("/HL/status-truk{$sep}")->assertInertia(fn (Page $p) => $p->whereNot('trucks.0.profit', null)->whereNot('profit', null));

        $kasir = User::create(['name' => 'Kasir', 'email' => 'k@test', 'password' => 'x']);
        $kasir->companies()->attach($this->hl, ['role' => 'kasir']);
        $this->actingAs($kasir);
        $this->get("/HL{$sep}")->assertInertia(fn (Page $p) => $p->where('kpis.profit', null)->where('kpis.lossTrucks', 0)
            ->where('money', null)->where('truckProfit', null)->where('kpis.income', fn ($v) => $v > 0)); // the work stays
        $this->get("/HL/status-truk{$sep}")->assertInertia(fn (Page $p) => $p->where('profit', null)
            ->where('trucks', fn ($trucks) => collect($trucks)->every(fn ($t) => $t['profit'] === null && $t['profitParts'] === null)));
    }

    public function test_the_figures_follow_the_chosen_scope(): void
    {
        $this->get('/HL')->assertInertia(fn (Page $p) => $p->component('hauling/dashboard')
            ->where('scope.view', 'range')->where('scope.from', '2026-10-01') // opens on the month of the current period (user, 2026-11-26)
            ->where('kpis.trips', 1)->where('chart.by', 'day')->where('chart.points.4.trips', 1)
            ->has('periods', 2)->where('periods.0', ['id' => (string) $this->sep->id, 'name' => 'Sep', 'from' => '2026-09-01', 'to' => '2026-09-30',
                'closed' => false, 'started' => true, 'current' => false])->where('periods.1.current', true));

        $this->get("/HL?period={$this->oct->id}")->assertInertia(fn (Page $p) => $p->where('scope.view', 'period')->where('scope.period', (string) $this->oct->id)->where('scope.label', 'Okt · 1–31 Okt 2026')
            ->has('chart.points', 31)); // a period is still one pick away

        $this->get("/HL?period={$this->sep->id}")->assertInertia(fn (Page $p) => $p->where('scope.period', (string) $this->sep->id)
            ->where('kpis.trips', 2)->where('kpis.income', 4000000)->where('trucks.0.trips', 2)); // T1's tile counts Sep

        // all time: both periods; the own truck's leasing (1.000.000 a period) counts once per period touched
        $this->get('/HL?view=all')->assertInertia(fn (Page $p) => $p->where('scope.view', 'all')->where('scope.from', '2026-09-10')->where('scope.to', '2026-10-20')
            ->where('kpis.trips', 3)->where('kpis.income', 6000000)->where('chart.by', 'day')
            ->where('kpis.profit', fn ($profit) => $profit < 6000000 - 2000000)); // wages and 2 × leasing come off

        $this->get('/HL?view=range&from=2026-10-31&to=2026-09-11')->assertInertia(fn (Page $p) => $p
            ->where('scope.from', '2026-09-11')->where('scope.to', '2026-10-31')->where('kpis.trips', 2)->where('scope.label', '11 Sep–31 Okt 2026'));
        $this->get('/HL?view=range&from=2026-01-01&to=2026-10-31')->assertInertia(fn (Page $p) => $p->where('chart.by', 'month')
            ->has('chart.points', 10)->where('chart.points.8', fn ($m) => $m['label'] === 'Sep 2026' && $m['trips'] === 2));
        $this->get('/HL?view=range&from=nope')->assertInertia(fn (Page $p) => $p->where('scope.view', 'period')); // a bad range falls back

        // compared with what came just before: the previous period, an equally long range, nothing for all time
        $this->get("/HL?period={$this->oct->id}")->assertInertia(fn (Page $p) => $p->where('compare', fn ($c) => $c['label'] === 'Sep · 1–30 Sep 2026'
            && [$c['trips'], $c['tonnes'], $c['income']] == [2, 40, 4000000] && $c['profit'] < $c['income']));
        $this->get("/HL?period={$this->sep->id}")->assertInertia(fn (Page $p) => $p->where('compare', null));
        $this->get('/HL?view=all')->assertInertia(fn (Page $p) => $p->where('compare', null));
        $this->get('/HL?view=range&from=2026-09-11&to=2026-10-31')->assertInertia(fn (Page $p) => $p
            ->where('compare.label', '22 Jul–10 Sep 2026')->where('compare.trips', 1)); // 51 days before 11 Sep: the 10 Sep trip

        // "right now" figures are the same whatever the scope
        $this->get("/HL?period={$this->sep->id}")->assertInertia(fn (Page $p) => $p->where('kpis.openTrips', 0)->where('kpis.receivable', 0)
            ->where('kpis.todo.trips', [])->where('kpis.todo.claims', [])->where('kpis.todo.invoices', [])); // the named items behind the counts
    }

    /** Laba per truk is the same rows as the Laba truk tile: ten trucks or fewer add up to it, best first. */
    public function test_laba_per_truk_ties_to_the_profit_tile(): void
    {
        $profit = null;
        $this->get('/HL?view=all')->assertInertia(fn (Page $p) => $p->where('kpis.profit', function ($v) use (&$profit) { $profit = $v; return true; })
            ->where('truckProfit', function ($t) use (&$profit) {
                $rows = collect($t['rows']);

                return $t['total'] === 2 && $rows->count() === 2 && $rows[0]['profit'] >= $rows[1]['profit'] && $rows->sum('profit') == $profit;
            }));
    }

    /** The truck × day grid (Kinerja Truk's Hari per truk tab) is the profit rows and the Dasbor's own days (user, 2026-11-24, moved 2026-11-27). */
    public function test_the_fleet_grid_ties_to_the_figures(): void
    {
        $page = fn (string $url) => $this->get($url)->assertOk()->viewData('page')['props'];
        $span = '?view=range&from=2026-09-01&to=2026-09-30';
        $dash = $page("/HL{$span}");
        $this->assertArrayNotHasKey('fleet', $dash, 'the Dasbor keeps the fleet calendar only');
        $fleet = collect($page("/HL/status-truk{$span}")['profit']['fleet']);
        $this->assertGreaterThan(0, $fleet->sum('trips'));
        $this->assertEqualsWithDelta($dash['kpis']['profit'], $fleet->sum('profit'), 1);
        $this->assertSame($dash['kpis']['trips'], $fleet->sum(fn ($r) => collect($r['cells'])->sum('trips')));
        $this->assertSame(collect($dash['chart']['points'])->sum('trips'), $fleet->sum('trips'));
        foreach ($fleet as $r) { // okupansi = the jalan cells over every day
            $this->assertEqualsWithDelta($r['occupancy'], collect($r['cells'])->where('status', 'trip')->count() / count($r['cells']), 1e-9, $r['truck']);
        }
        $this->assertSame([], $page('/HL/status-truk?view=range&from=2026-01-01&to=2026-09-30')['profit']['fleet'][0]['cells'], 'a long span keeps the counts only');
    }
}
