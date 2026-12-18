<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Period;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * Ringkasan (/pemilik) against the company pages a kepala or admin reads for the same period (user, 2026-10-31):
 * if the owner and a company ever see two different numbers for one thing, this fails before they do.
 */
class OwnerReconcileTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        Carbon::setTestNow('2026-11-27 10:00');
        $this->actingAs(User::where('email', 'owner@armada.test')->first());
    }

    /** The props of an Inertia page. Each request is fresh in production: the company a company page bound must not leak into /pemilik. */
    private function props(string $url): array
    {
        app()->forgetInstance(Company::CURRENT);

        return $this->get($url)->assertOk()->viewData('page')['props'];
    }

    /** The owner's Ringkasan row of this company, for the period with this code. */
    private function ringkasan(string $company, string $code): array
    {
        $props = $this->props("/pemilik?periode={$code}");
        $this->assertSame($code, $props['period']);

        return collect($props['perCompany'])->firstWhere('code', $company);
    }

    private function code(string $company, int|string $periodId): string
    {
        return Period::withoutGlobalScopes()->where('company_id', Company::where('code', $company)->value('id'))->findOrFail($periodId)->code;
    }

    public function test_hauling_dashboard_and_ringkasan_agree_in_every_started_period(): void
    {
        $periods = Period::withoutGlobalScopes()->where('company_id', Company::where('code', Company::HAULING)->value('id'))
            ->where('starts_on', '<=', today())->get();
        $this->assertGreaterThan(1, $periods->count());

        foreach ($periods as $period) {
            $kpis = $this->props("/HL?period={$period->id}")['kpis'];
            $hl = $this->ringkasan(Company::HAULING, $period->code);
            $this->assertEqualsWithDelta($kpis['income'], $hl['sales'], 1, "{$period->code}: pendapatan");
            $this->assertEqualsWithDelta($kpis['profit'], $hl['margin'], 1, "{$period->code}: laba truk");
            $this->assertEqualsWithDelta($kpis['receivable'], $hl['receivable'], 1, 'piutang Hauling');
        }
    }

    public function test_bengkel_dashboard_and_ringkasan_agree(): void
    {
        $dashboard = $this->props('/WS');
        $this->assertSame('range', $dashboard['scope']['view'], 'it opens on a month (user, 2026-11-26)');
        $this->assertSame('2026-11-01', $dashboard['scope']['from'], 'the month of the period commissions are worked out for');
        $ws = collect($this->props('/pemilik?bulan=2026-11')['perCompany'])->firstWhere('code', Company::WORKSHOP); // Nov has two periodes: the month is both
        $k = $dashboard['kpis'];

        $this->assertGreaterThan(0, $k['sales']);
        $this->assertEqualsWithDelta($k['sales'], $ws['sales'], 0.01, 'penjualan bengkel');
        $this->assertEqualsWithDelta($k['credit'], $ws['receivable'], 0.01, 'piutang bengkel');
        $this->assertEqualsWithDelta($k['potong'], $ws['potong'], 0.01, 'potong bengkel');

        $receivables = $this->props('/WS/piutang');
        $this->assertEqualsWithDelta(collect($receivables['groups'])->sum('left'), $ws['receivable'], 0.01, 'halaman Piutang bengkel');
    }

    public function test_kantin_pages_and_ringkasan_agree(): void
    {
        $profit = $this->props('/KT/laba-rugi');
        $code = $this->code(Company::KANTIN, $profit['period']);
        $kt = $this->ringkasan(Company::KANTIN, $code);

        $this->assertGreaterThan(0, $profit['total']['amount']);
        $this->assertEqualsWithDelta($profit['total']['amount'], $kt['sales'], 0.01, 'penjualan kantin');
        $this->assertEqualsWithDelta($profit['total']['margin'], $kt['margin'], 0.01, 'laba kotor kantin');

        $dashboard = $this->props('/KT');
        $this->assertSame('range', $dashboard['scope']['view'], 'Dasbor opens on a month: the month of the last sale');
        $this->assertSame('2026-11-01', $dashboard['scope']['from']);
        $month = collect($this->props('/pemilik?bulan=2026-11')['perCompany'])->firstWhere('code', Company::KANTIN); // the Dasbor's month is both Nov periodes
        $this->assertEqualsWithDelta($dashboard['sum']['amount'], $month['sales'], 0.01, 'Dasbor kantin');
        $this->assertEqualsWithDelta($dashboard['owing']['credit'], $kt['receivable'], 0.01, 'kredit kantin = piutang di Ringkasan');
    }

    /** The Bengkel and Kantin Dasbor follow the period picker (user, 2026-11-03): in every started period they match Ringkasan. */
    public function test_bengkel_and_kantin_dashboards_follow_the_picker_in_every_period(): void
    {
        foreach ([Company::WORKSHOP => fn ($p) => $p['kpis']['sales'], Company::KANTIN => fn ($p) => $p['sum']['amount']] as $company => $sales) {
            $periods = Period::withoutGlobalScopes()->where('company_id', Company::where('code', $company)->value('id'))->where('starts_on', '<=', today())->get();
            $this->assertGreaterThan(1, $periods->count());
            foreach ($periods as $period) {
                $dashboard = $this->props("/{$company}?period={$period->id}");
                $this->assertSame((string) $period->id, $dashboard['scope']['period']);
                $this->assertEqualsWithDelta($this->ringkasan($company, $period->code)['sales'], $sales($dashboard), 0.01, "{$company} {$period->code}: penjualan");
            }
        }
    }

    public function test_laba_rugi_agrees_with_ringkasan_in_every_period(): void
    {
        $intercompany = 0;
        foreach ($this->props('/pemilik/laba-rugi')['periods'] as $column) {
            $code = $column['value'];
            $props = $this->props("/pemilik/laba-rugi?periode={$code}");
            $page = $this->props("/pemilik?periode={$code}");
            $ringkasan = collect($page['perCompany'])->keyBy('code');
            // the bridge the page shows: laba truk − truk mitra = Laba Rugi's Hauling before gaji
            $hl = collect($props['perCompany'])->firstWhere('code', Company::HAULING)['pnl'];
            $gaji = collect($hl['beban'])->first(fn ($b) => str_starts_with($b[0], 'Gaji karyawan'))[1] ?? 0;
            $this->assertEqualsWithDelta(collect($hl['pendapatan'])->sum(1) - collect($hl['hpp'])->sum(1) - collect($hl['beban'])->sum(1) + $gaji,
                $ringkasan[Company::HAULING]['margin'] - $page['hauling']['partner'], 0.01, "{$code}: laba truk − truk mitra = Laba Rugi Hauling");
            foreach ($props['perCompany'] as $company) {
                if (! $company['pnl']) {
                    continue;
                }
                $this->assertEqualsWithDelta(collect($company['pnl']['pendapatan'])->sum(1), $ringkasan[$company['code']]['sales'], 0.01, "{$code} {$company['code']}: pendapatan");
            }
            // Hauling's "Bengkel internal" is what the workshop billed it, the same figure the combined P&L eliminates
            $wsta = collect($hl['hpp'])->firstWhere(0, 'Bengkel internal')[1];
            $this->assertEqualsWithDelta($props['intercompany'], $wsta, 0.01, "{$code}: Bengkel internal = antarperusahaan");
            $intercompany += $props['intercompany'];
        }
        $this->assertGreaterThan(0, $intercompany);
    }

    /** A month is its half-month periods added up (user, 2026-11-26): Ringkasan and Laba Rugi agree with the periods, and a month with one period is that period. */
    public function test_a_month_is_its_periods_added_up(): void
    {
        $month = $this->props('/pemilik?bulan=2026-10');
        $this->assertSame('2026-10', $month['period']);
        $this->assertSame(['view' => 'range', 'from' => '2026-10-01', 'label' => 'Oktober 2026'], array_intersect_key($month['scope'], array_flip(['view', 'from', 'label'])));
        $halves = [$this->props('/pemilik?periode=2026-10-P1'), $this->props('/pemilik?periode=2026-10-P2')];
        foreach (collect($month['perCompany']) as $i => $company) {
            foreach (['sales', 'margin'] as $key) {
                $this->assertEqualsWithDelta($halves[0]['perCompany'][$i][$key] + $halves[1]['perCompany'][$i][$key], $company[$key], 1, "{$company['code']} {$key}: Okt = P1 + P2");
            }
        }
        $this->assertGreaterThan(0, $month['perCompany'][0]['sales']);
        $this->assertSame('range', ((array) $month['scopeQuery']['HL'])['view']);

        // September has only periode 2 in the sample: the month is that period
        $sep = $this->props('/pemilik?bulan=2026-09')['perCompany'];
        $p2 = $this->props('/pemilik?periode=2026-09-P2')['perCompany'];
        foreach ($sep as $i => $company) {
            $this->assertEqualsWithDelta($p2[$i]['sales'], $company['sales'], 0.01, $company['code']);
            $this->assertEqualsWithDelta($p2[$i]['margin'], $company['margin'], 0.01, $company['code']);
        }
        // a month with nothing starts falls back to the newest period instead of an error
        $this->assertSame('2026-11-P2', $this->props('/pemilik?bulan=2031-01')['period']);
    }

    public function test_every_laba_rugi_line_is_its_records_summed(): void
    {
        $checked = 0;
        $periods = collect($this->props('/pemilik/laba-rugi')['periods'])->pluck('value');
        // every period, and every month (as ?bulan=)
        $urls = $periods->map(fn ($code) => "/pemilik/laba-rugi?periode={$code}")->merge($periods->map(fn ($code) => substr($code, 0, 7))->unique()->map(fn ($m) => "/pemilik/laba-rugi?bulan={$m}"));
        foreach ($urls as $url) {
            $column = ['value' => $url];
            foreach ($this->props($url)['perCompany'] as $company) {
                foreach ($company['pnl'] ?? [] as $section => $lines) {
                    foreach ($lines as [$label, $amount]) {
                        $records = $company['sources'][preg_replace('/ \(.*$/', '', $label)] ?? [];
                        $this->assertEqualsWithDelta($amount, collect($records)->sum(1), 0.01, "{$column['value']} {$company['code']} {$section}: {$label}");
                        foreach ($records as $record) {
                            $this->assertStringStartsWith('/', $record[3], "{$label}: {$record[0]} links to its page");
                        }
                        $checked += abs($amount) > 0 ? 1 : 0;
                    }
                }
            }
        }
        $this->assertGreaterThan(10, $checked, 'the sample has lines with amounts to explain');
    }

    public function test_laba_per_truk_marks_trucks_whose_repair_is_not_billed_yet(): void
    {
        $newest = $this->props('/HL/status-truk')['profit']; // opens on the month of the newest period
        $this->assertNotEmpty((array) $newest['inWorkshop'], 'the sample has HL trucks in the workshop');
        $sep = Period::withoutGlobalScopes()->where('company_id', Company::where('code', Company::HAULING)->value('id'))->where('code', '2026-09-P2')->value('id');
        $this->assertEmpty((array) $this->props("/HL/status-truk?period={$sep}")['profit']['inWorkshop'], 'an older period is already billed');
    }
}
