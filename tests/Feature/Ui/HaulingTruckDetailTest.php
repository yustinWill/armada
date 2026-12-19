<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\TankCheck;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Period;
use App\Models\User;
use App\Services\Hauling\Periods;
use App\Services\Hauling\TruckProfit;
use App\Services\Owner\Figures;
use App\Support\BusinessTime;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** /HL/truk/{truck}: one truck's status, money per period, workshop and work per month, and the logs of the scope picked. */
class HaulingTruckDetailTest extends TestCase
{
    use RefreshDatabase;

    private Truck $truck;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        Carbon::setTestNow('2026-12-19 10:00');
        // a truck of the sample that is in the workshop now
        $code = array_key_first(app(Figures::class)->inWorkshop());
        $this->truck = Truck::withoutGlobalScopes()->where('code', $code)->sole();
    }

    public function test_the_page_ties_to_truck_profit_and_shows_the_open_job(): void
    {
        $this->actingAs(User::where('email', 'hauling@armada.test')->first());
        app()->instance(Company::CURRENT, Company::where('code', Company::HAULING)->first()); // for Periods and the scoped models below
        $current = Periods::current();
        $profit = TruckProfit::forPeriod($current)[$this->truck->id]['profit'] ?? null;
        $trips = Trip::where('truck_id', $this->truck->id)->where('status', '!=', 'cancelled')->whereBetween('date', [$current->starts_on->toDateString(), $current->ends_on->toDateString()])->count();
        $periods = Period::where('starts_on', '<=', today())->orderBy('starts_on')->get();
        $lifetime = $periods->sum(fn ($p) => TruckProfit::forPeriod($p)[$this->truck->id]['profit'] ?? 0);

        // it opens on the month of the current period (user, 2026-11-26)
        $this->get("/HL/truk/{$this->truck->id}")->assertOk()->assertInertia(fn (Page $p) => $p->where('scope.view', 'range')
            ->where('scope.from', $current->starts_on->copy()->startOfMonth()->toDateString()));

        $this->get("/HL/truk/{$this->truck->id}?period={$current->id}")->assertOk()->assertInertia(fn (Page $p) => $p->component('hauling/trucks/show')
            ->where('truck.code', $this->truck->code)->where('status.status', 'workshop')
            ->where('scope.period', (string) $current->id)
            ->where('kpis.profit', fn ($v) => abs($v - $profit) < 0.01)
            ->has('trips', $trips)
            ->has('byPeriod', $periods->count())
            ->where('byPeriod', fn ($rows) => abs(collect($rows)->sum('profit') - $lifetime) < 0.01)
            ->where('jobs', fn ($jobs) => collect($jobs)->contains(fn ($j) => $j['out'] === null && count($j['lines']) >= 0))
            ->where('byMonth', fn ($months) => count($months) > 0));

        // all time: every trip that was not cancelled
        $this->get("/HL/truk/{$this->truck->id}?view=all")->assertOk()->assertInertia(fn (Page $p) => $p->where('scope.view', 'all')
            ->has('trips', Trip::where('truck_id', $this->truck->id)->where('status', '!=', 'cancelled')->count()));
    }

    public function test_the_owner_opens_it_and_the_kantin_does_not(): void
    {
        $this->truck->update(['in_service_on' => BusinessTime::today()->subMonthsNoOverflow(32), 'tank_liters' => 200]);
        $this->actingAs(User::where('email', 'owner@armada.test')->first())->get("/HL/truk/{$this->truck->id}")->assertOk()
            ->assertInertia(fn (Page $p) => $p->where('truck.age', '2 th 8 bln')->where('truck.tankLiters', 200)); // the spec card
        $this->truck->update(['in_service_on' => BusinessTime::today()->subDays(3)]);
        $this->get("/HL/truk/{$this->truck->id}")->assertInertia(fn (Page $p) => $p->where('truck.age', 'baru'));
        app()->forgetInstance(Company::CURRENT);
        $this->actingAs(User::where('email', 'kantin@armada.test')->first());
        $this->assertContains($this->get("/HL/truk/{$this->truck->id}")->status(), [403, 404]);
    }

    /** The Servis figure (done jobs + outside bills listed) is the bengkel cost inside Laba, for every truck in every started period. */
    public function test_servis_billed_equals_the_workshop_cost_in_laba(): void
    {
        $this->actingAs(User::where('email', 'hauling@armada.test')->first());
        app()->instance(Company::CURRENT, Company::where('code', Company::HAULING)->first());
        $checked = 0;
        foreach (Period::where('starts_on', '<=', today())->get() as $period) {
            $profit = TruckProfit::forPeriod($period);
            foreach (Truck::all() as $truck) {
                $props = $this->get("/HL/truk/{$truck->id}?period={$period->id}")->assertOk()->viewData('page')['props'];
                $billed = collect($props['jobs'])->whereNotNull('out')->sum('total') + collect($props['outside'])->sum('amount');
                $this->assertEqualsWithDelta($profit[$truck->id]['workshop'] ?? 0, $billed, 0.01, "{$truck->code} {$period->name}");
                $this->assertSame([$period->name], collect($props['byPeriod'])->where('picked', true)->pluck('name')->all());
                $checked += $billed > 0;
            }
        }
        $this->assertGreaterThan(0, $checked, 'the sample has billed workshop jobs');
    }

    /** The tank estimate is every claimed litre minus every trip's standard up to that point, carried into the period; a claim's panel agrees. */
    public function test_the_tank_estimate_ties_to_the_claims_and_trips(): void
    {
        $this->actingAs(User::where('email', 'hauling@armada.test')->first());
        app()->instance(Company::CURRENT, Company::where('code', Company::HAULING)->first());
        // the period of the truck's latest claim: the truck in the workshop now may have run nothing in the current one
        $last = FuelClaim::where('truck_id', $this->truck->id)->max('date');
        $current = Period::where('starts_on', '<=', $last)->where('ends_on', '>=', $last)->first();
        [$from, $to] = [$current->starts_on->toDateString(), $current->ends_on->toDateString()];
        $net = fn (string $op, string $date) => FuelClaim::where('truck_id', $this->truck->id)->where('date', $op, $date)->get()->sum(fn ($c) => $c->liters())
            - Trip::where('truck_id', $this->truck->id)->where('status', '!=', 'cancelled')->where('date', $op, $date)->sum('standard_liters');

        $tank = $this->get("/HL/truk/{$this->truck->id}?period={$current->id}")->assertOk()->viewData('page')['props']['tank'];
        $this->assertEqualsWithDelta($net('<', $from), $tank['opening'], 0.01, 'carried in from before the period');
        $this->assertEqualsWithDelta($net('<=', $to), collect($tank['rows'])->last()['balance'], 0.01, 'at the end of the period');
        // on one day the fills come before the trips
        collect($tank['rows'])->groupBy('date')->each(fn ($day) => $this->assertSame($day->sortBy(fn ($r) => $r['kind'] === 'fill' ? 0 : 1)->pluck('number')->all(), $day->pluck('number')->all()));

        $claim = FuelClaim::where('truck_id', $this->truck->id)->latest('date')->first();
        $panel = $this->getJson("/HL/klaim-solar/{$claim->id}")->assertOk()->json('tank');
        $this->assertEqualsWithDelta($net('<=', $claim->date->toDateString()), $panel['level'], 0.01, 'the panel reads the estimate at the end of the claim day');
        $this->assertSame(200.0, (float) $panel['capacity']);
    }

    /** Cek tangki: the estimate continues from the reading; only Kepala/Pemilik record it; a removed check leaves the estimate and stays on record. */
    public function test_a_tank_check_restarts_the_estimate_from_its_reading(): void
    {
        $kepala = User::where('email', 'hauling@armada.test')->first();
        app()->instance(Company::CURRENT, Company::where('code', Company::HAULING)->first());
        $day = Periods::current()->starts_on->addDays(2)->toDateString(); // on or before today, with trips after it
        $url = "/HL/truk/{$this->truck->id}/cek-tangki";

        $this->actingAs(User::where('email', 'admin.hauling@armada.test')->first())->post($url, ['date' => $day, 'liters' => 50, 'note' => 'x'])->assertForbidden();
        $this->actingAs($kepala)->post($url, ['date' => $day, 'liters' => 999, 'note' => 'x'])->assertSessionHasErrors('liters'); // above the 200 L tank
        $this->actingAs($kepala)->post($url, ['date' => $day, 'liters' => 50, 'note' => 'dicek dipstik'])->assertSessionHasNoErrors();

        $rows = collect($this->get("/HL/truk/{$this->truck->id}")->viewData('page')['props']['tank']['rows']);
        $at = $rows->search(fn ($r) => $r['kind'] === 'check');
        $this->assertSame(50.0, (float) $rows[$at]['balance']);
        $this->assertTrue($rows->slice($at + 1)->every(fn ($r) => $r['date'] !== $rows[$at]['date']), 'a check reads the end of its day');
        $after = $rows->slice($at + 1);
        $this->assertEqualsWithDelta(50 + $after->sum('liters'), $rows->last()['balance'], 0.01, 'the estimate runs on from the reading');

        $check = TankCheck::sole();
        $this->delete("{$url}/{$check->id}")->assertRedirect();
        $tank = $this->get("/HL/truk/{$this->truck->id}")->viewData('page')['props']['tank'];
        $this->assertFalse(collect($tank['rows'])->contains('kind', 'check'));
        $this->assertCount(1, $tank['removed']);
        $this->assertSame($kepala->id, TankCheck::onlyTrashed()->sole()->deleted_by);
    }

    /** Each KS and ST opens its own page; the claim page links its trips and the side panel still gets JSON. */
    public function test_a_claim_and_a_trip_open_their_own_pages(): void
    {
        $this->actingAs(User::where('email', 'hauling@armada.test')->first());
        $claim = FuelClaim::where('truck_id', $this->truck->id)->has('trips')->with('trips')->first();
        $trip = $claim->trips->first();

        $this->get("/HL/klaim-solar/{$claim->id}")->assertOk()->assertInertia(fn (Page $p) => $p->component('hauling/fuel-claims/show')
            ->where('claim.number', $claim->number)->where('claim.liters', fn ($l) => abs($l - $claim->liters()) < 0.01)
            ->where('claim.trips', fn ($trips) => collect($trips)->pluck('id')->contains($trip->id)));
        $selisih = collect($this->getJson("/HL/klaim-solar/{$claim->id}")->assertOk()->assertJsonPath('number', $claim->number)->json('steps'))->firstWhere(0, 'Selisih');
        $this->assertSame(sprintf('%+d L · %+.1f%%', round($claim->liters() - $claim->standard_liters), $claim->variance() * 100), $selisih[2]); // litres first
        $this->get("/HL/surat-tugas/{$trip->id}")->assertOk()->assertInertia(fn (Page $p) => $p->component('hauling/trips/show')
            ->where('trip.number', $trip->number)->where('trip.claim.number', $claim->number));
    }

    /** The same fill entered twice shows as two claims of one truck on one day: both say "dobel?" and name the other. */
    public function test_two_claims_of_a_truck_on_one_day_are_marked(): void
    {
        $this->actingAs(User::where('email', 'hauling@armada.test')->first());
        // an own truck's latest claim: a mitra truck's claims are frozen once its period is settled
        $first = FuelClaim::whereHas('truck', fn ($q) => $q->whereNull('partner_id'))->latest('date')->first();
        $this->assertSame([], FuelClaim::sameDay([$first]), 'the sample has one claim a day');
        $second = $first->replicate(['number'])->fill(['number' => 'KS-DOBEL', 'status' => 'pending', 'deduction_id' => null]);
        $second->save();

        $twins = FuelClaim::sameDay([$first, $second]);
        $this->assertSame([['id' => $second->id, 'number' => 'KS-DOBEL']], $twins[$first->id]);
        $this->assertSame($first->number, $twins[$second->id][0]['number']);
        $this->get("/HL/klaim-solar/{$second->id}")->assertInertia(fn (Page $p) => $p->where('claim.twins.0.number', $first->number));
    }

    /** The lists take the standard picker (user, 2026-11-03): Semua waktu by default, a period, or a date range. */
    public function test_the_trip_list_follows_the_standard_period_picker(): void
    {
        $this->actingAs(User::where('email', 'hauling@armada.test')->first());
        app()->instance(Company::CURRENT, Company::where('code', Company::HAULING)->first());
        $count = fn (string $q) => $this->get("/HL/surat-tugas?tab=all&per_page=100{$q}")->assertOk()->viewData('page')['props']['trips']['total'];
        $current = Periods::current();

        $this->assertSame(Trip::count(), $count(''), 'opens on Semua waktu');
        $this->assertSame(Trip::whereBetween('date', [$current->starts_on->toDateString(), $current->ends_on->toDateString()])->count(), $count("&period={$current->id}"));
        $this->assertSame(Trip::whereBetween('date', ['2026-10-01', '2026-10-05'])->count(), $count('&view=range&from=2026-10-05&to=2026-10-01'), 'a range either way round');
        $this->get('/HL/surat-tugas')->assertInertia(fn (Page $p) => $p->where('scope.view', 'all')->where('scope.label', 'Semua waktu'));

        // a tab's badge counts within the range on screen (user, 2026-12-19: "Menunggu tiba 3" over an empty day)
        $day = Trip::where('status', 'done')->value('date')->toDateString();
        $this->get("/HL/surat-tugas?tab=open&view=range&from={$day}&to={$day}")->assertInertia(fn (Page $p) => $p
            ->where('counts.open', fn ($n) => (int) $n === Trip::where('status', 'open')->whereBetween('date', [$day, $day])->count())
            ->where('counts.done', fn ($n) => (int) $n === Trip::where('status', 'done')->whereBetween('date', [$day, $day])->count())
            ->where('trips.total', Trip::where('status', 'open')->whereBetween('date', [$day, $day])->count()));
        // a day with no trips at all counts 0, not null (staging, 2026-12-19)
        $this->get('/HL/surat-tugas?tab=open&view=range&from=2030-01-01&to=2030-01-01')->assertInertia(fn (Page $p) => $p
            ->where('counts.open', fn ($n) => $n !== null && (int) $n === 0)->where('counts.done', fn ($n) => $n !== null && (int) $n === 0));
    }

    public function test_status_truk_lists_the_whole_fleet_and_opens_on_the_status_asked(): void
    {
        $this->actingAs(User::where('email', 'hauling@armada.test')->first());
        $this->get('/HL/status-truk?status=workshop')->assertOk()->assertInertia(fn (Page $p) => $p->component('hauling/trucks/status')
            ->where('status', 'workshop')
            ->has('trucks', Truck::withoutGlobalScopes()->where('company_id', $this->truck->company_id)->count())
            ->where('trucks', fn ($trucks) => collect($trucks)->contains(fn ($t) => $t['code'] === $this->truck->code && $t['status'] === 'workshop'))
            ->where('nav', fn ($nav) => collect($nav)->firstWhere('group', 'Harian')['items'][0]['label'] === 'Kinerja Truk'));
    }
}
