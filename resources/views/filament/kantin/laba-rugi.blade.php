@php
    $rp = fn ($v) => 'Rp '.number_format($v, 0, ',', '.');
    $pct = fn ($a, $b) => $b ? number_format($a / $b * 100, 1, ',', '.').'%' : '–';
@endphp
<x-filament-panels::page>
    <style>
        .kl-bar { display: flex; gap: .75rem; align-items: center; flex-wrap: wrap; }
        .kl-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: .75rem; }
        .kl-kpi { padding: .9rem 1rem; border-radius: .75rem; background: white; box-shadow: 0 0 0 1px var(--gray-200); }
        .dark .kl-kpi { background: var(--gray-900); box-shadow: 0 0 0 1px var(--gray-800); }
        .kl-kpi span { font-size: .8rem; color: var(--gray-500); }
        .kl-kpi b { display: block; font-size: 1.5rem; font-variant-numeric: tabular-nums; }
        .kl-t { width: 100%; border-collapse: collapse; font-size: .875rem; }
        .kl-t th { text-align: left; font-weight: 600; color: var(--gray-500); padding: .5rem; border-bottom: 1px solid var(--gray-200); }
        .kl-t td { padding: .45rem .5rem; border-bottom: 1px solid var(--gray-100); font-variant-numeric: tabular-nums; }
        .dark .kl-t th, .dark .kl-t td { border-color: var(--gray-800); }
        .kl-t .num { text-align: right; white-space: nowrap; }
        .kl-t tfoot td { font-weight: 700; border-top: 2px solid var(--gray-300); }
        .kl-neg { color: var(--danger-600); }
        .kl-sub { color: var(--gray-500); font-size: .75rem; }
    </style>

    <div class="kl-bar">
        <x-filament::input.wrapper style="min-width: 18rem">
            <x-filament::input.select wire:model.live="period" aria-label="Periode">
                @foreach ($periods as $p)
                    <option value="{{ $p->id }}">{{ $p->name }} · {{ $p->starts_on->translatedFormat('j M') }}–{{ $p->ends_on->translatedFormat('j M Y') }}</option>
                @endforeach
            </x-filament::input.select>
        </x-filament::input.wrapper>
        <span class="kl-sub">Laba kotor = penjualan − HPP rata-rata bergerak. Gaji dan beban lain belum masuk.</span>
    </div>

    @include('filament.kantin.price-notice', ['items' => $overpriced])

    <div class="kl-kpis">
        <div class="kl-kpi"><span>Penjualan</span><b>{{ $rp($total['amount']) }}</b><span>{{ $total['count'] }} nota · {{ $total['days'] }} hari</span></div>
        <div class="kl-kpi"><span>HPP</span><b>{{ $rp($total['hpp']) }}</b><span>rata-rata bergerak</span></div>
        <div class="kl-kpi"><span>Laba kotor</span><b class="{{ $total['margin'] < 0 ? 'kl-neg' : '' }}">{{ $rp($total['margin']) }}</b><span>margin {{ $pct($total['margin'], $total['amount']) }}</span></div>
    </div>

    <x-filament::section heading="Per hari">
        @if ($days->isEmpty())
            <p class="kl-sub">Belum ada penjualan di periode ini.</p>
        @else
            <table class="kl-t">
                <thead><tr><th>Tanggal</th><th class="num">Nota</th><th class="num">Penjualan</th><th class="num">HPP</th><th class="num">Laba kotor</th><th class="num">Margin</th></tr></thead>
                <tbody>
                    @foreach ($days as $d)
                        <tr>
                            <td>{{ \Illuminate\Support\Carbon::parse($d['date'])->translatedFormat('D, j M Y') }}
                                @if ($d['sheet'] > 0)<span class="kl-sub">· {{ $d['sheet'] == $d['amount'] ? 'rekap sheet' : 'termasuk rekap sheet '.$rp($d['sheet']) }}</span>@endif
                            </td>
                            <td class="num">{{ $d['count'] }}</td>
                            <td class="num">{{ $rp($d['amount']) }}</td>
                            <td class="num">{{ $rp($d['hpp']) }}</td>
                            <td class="num {{ $d['margin'] < 0 ? 'kl-neg' : '' }}">{{ $rp($d['margin']) }}</td>
                            <td class="num">{{ $pct($d['margin'], $d['amount']) }}</td>
                        </tr>
                    @endforeach
                </tbody>
                <tfoot><tr><td>Total {{ $current?->name }}</td><td class="num">{{ $total['count'] }}</td><td class="num">{{ $rp($total['amount']) }}</td><td class="num">{{ $rp($total['hpp']) }}</td><td class="num">{{ $rp($total['margin']) }}</td><td class="num">{{ $pct($total['margin'], $total['amount']) }}</td></tr></tfoot>
            </table>
        @endif
    </x-filament::section>

    <x-filament::section heading="Per periode">
        <table class="kl-t">
            <thead><tr><th>Periode</th><th class="num">Hari</th><th class="num">Nota</th><th class="num">Penjualan</th><th class="num">HPP</th><th class="num">Laba kotor</th><th class="num">Margin</th></tr></thead>
            <tbody>
                @foreach ($byPeriod as $r)
                    <tr>
                        <td><a href="#" wire:click.prevent="$set('period', {{ $r['period']->id }})" style="text-decoration: underline">{{ $r['period']->name }}</a>
                            <span class="kl-sub">{{ $r['period']->starts_on->translatedFormat('j M') }}–{{ $r['period']->ends_on->translatedFormat('j M Y') }}</span></td>
                        <td class="num">{{ $r['days'] }}</td>
                        <td class="num">{{ $r['count'] }}</td>
                        <td class="num">{{ $rp($r['amount']) }}</td>
                        <td class="num">{{ $rp($r['hpp']) }}</td>
                        <td class="num {{ $r['margin'] < 0 ? 'kl-neg' : '' }}">{{ $rp($r['margin']) }}</td>
                        <td class="num">{{ $pct($r['margin'], $r['amount']) }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    </x-filament::section>
</x-filament-panels::page>
