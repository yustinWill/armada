<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Period;
use App\Services\Hauling\Periods;
use App\Services\Hauling\Productivity;
use App\Services\Hauling\TruckProfit;
use App\Support\Scope;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Inertia\Inertia;

/**
 * Laba per Truk, Sopir and Rute: rows from the hauling services for one period, shown by one report page
 * (columns typed money|num|pct|text) with totals on top and a CSV that opens in Excel.
 */
class ReportController extends Controller
{
    use PeriodDocuments;

    private const REPORTS = [
        'laba-truk' => ['Laba per Truk', 'Pendapatan − upah − solar − bengkel − biaya lain − leasing per truk.'],
        'sopir' => ['Produktivitas Sopir', 'Ritase, tonase, hari kerja, dan solar dibanding standar per sopir.'],
        'rute' => ['Produktivitas Rute', 'Ritase, tonase, dan pendapatan per rute.'],
    ];

    public function show(Request $request, Company $company, string $report)
    {
        abort_unless(isset(self::REPORTS[$report]), 404);
        if ($report === 'laba-truk') { // one page for the trucks (user, 2026-11-26); the CSV below stays
            return redirect()->route('hauling.trucks.status', ['company' => $company->code, 'tampil' => 'laba'] + $request->only('period', 'view', 'from', 'to'));
        }
        [, $period, $from, $to] = Scope::read($request); // the reports are per period
        $rows = $period ? $this->rows($report, $period) : collect();

        return Inertia::render('hauling/reports/show', [
            'report' => $report, 'title' => self::REPORTS[$report][0], 'description' => self::REPORTS[$report][1],
            'period' => (string) $period?->id, 'scope' => Scope::prop('period', $period, $from, $to), 'choices' => Scope::periods(),
            'columns' => $this->columns($report), 'rows' => $rows->values(), 'totals' => $this->totals($report, $rows),
        ]);
    }

    public function csv(Request $request, Company $company, string $report)
    {
        abort_unless(isset(self::REPORTS[$report]), 404);
        $period = Periods::find($request->query('period')) ?? abort(404);
        $columns = $this->columns($report);
        $rows = $this->rows($report, $period);

        return response()->streamDownload(function () use ($columns, $rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // Excel reads UTF-8
            fputcsv($out, array_column($columns, 'label'), ';');
            foreach ($rows as $r) {
                // semicolons and decimal commas: what Excel in Indonesian expects
                fputcsv($out, array_map(fn ($c) => is_float($r[$c['key']]) ? str_replace('.', ',', (string) round($r[$c['key']], 4)) : $r[$c['key']], $columns), ';');
            }
            fclose($out);
        }, str(self::REPORTS[$report][0].' '.$period->name)->slug().'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function rows(string $report, Period $period): Collection
    {
        return match ($report) {
            'laba-truk' => (fn ($routes) => TruckProfit::forPeriod($period)->map(fn ($r) => $r + [
                'owner' => $r['own'] ? 'Milik sendiri' : 'Mitra · '.$r['partner'], 'routes' => $routes[$r['truck_id']] ?? [],
            ]))(Productivity::routesByTruck($period)),
            'sopir' => Productivity::byDriver($period),
            'rute' => Productivity::byRoute($period),
        };
    }

    private function columns(string $report): array
    {
        $c = fn ($key, $label, $type = 'text') => compact('key', 'label', 'type');

        return match ($report) {
            'laba-truk' => [
                $c('truck', 'Truk'), $c('owner', 'Kepemilikan'), $c('trips', 'Ritase', 'num'), $c('tonnes', 'Ton', 'num1'),
                $c('occupancy', 'Okupansi', 'pct'), $c('income', 'Pendapatan', 'money'), $c('wages', 'Upah sopir', 'money'),
                $c('fuel', 'Solar', 'money'), $c('fuel_variance', 'Solar vs standar', 'variance'), $c('workshop', 'Bengkel', 'money'),
                $c('other', 'Biaya lain', 'money'), $c('leasing', 'Leasing', 'money'), $c('profit', 'Laba', 'profit'), $c('carried', 'Rugi lalu', 'money'),
            ],
            'sopir' => [
                $c('driver', 'Sopir'), $c('trips', 'Ritase', 'num'), $c('tonnes', 'Ton', 'num1'), $c('tonnes_per_trip', 'Ton/ritase', 'num2'),
                $c('days', 'Hari kerja', 'num'), $c('occupancy', 'Okupansi', 'pct'), $c('trucks', 'Truk dipakai', 'num'),
                $c('wages', 'Upah', 'money'), $c('fuel_variance', 'Solar vs standar', 'variance'),
            ],
            'rute' => [
                $c('route', 'Rute'), $c('trips', 'Ritase', 'num'), $c('tonnes', 'Ton', 'num1'), $c('tonnes_per_trip', 'Ton/ritase', 'num2'),
                $c('trucks', 'Truk', 'num'), $c('income', 'Pendapatan', 'money'), $c('wages', 'Upah sopir', 'money'), $c('fuel_variance', 'Solar vs standar', 'variance'),
            ],
        };
    }

    /** [label, value, type, tone] cards above the table. */
    private function totals(string $report, Collection $rows): array
    {
        $liters = $rows->sum('fuel_liters');
        $standard = $rows->sum('standard_liters');
        $fuel = ['Solar vs standar', $standard ? ($liters - $standard) / $standard : 0, 'variance', null];

        return match ($report) {
            'laba-truk' => [
                ['Ritase', $rows->sum('trips'), 'num', null], ['Ton', $rows->sum('tonnes'), 'num', null],
                ['Pendapatan', $rows->sum('income'), 'jt', null], ['Laba', $rows->sum('profit'), 'jt', $rows->sum('profit') < 0 ? 'bad' : 'good'],
                ['Truk rugi', $rows->where('profit', '<', 0)->count(), 'num', null], $fuel,
            ],
            'sopir' => [
                ['Sopir aktif', $rows->count(), 'num', null], ['Ritase', $rows->sum('trips'), 'num', null],
                ['Ritase per sopir', $rows->count() ? $rows->avg('trips') : 0, 'num1', null], $fuel,
            ],
            'rute' => [
                ['Rute aktif', $rows->count(), 'num', null], ['Ritase', $rows->sum('trips'), 'num', null], ['Pendapatan', $rows->sum('income'), 'jt', null], $fuel,
            ],
        };
    }
}
