@php($t = $this->record)
<x-filament-panels::page>
    <style>
        .st-sheet { max-width: 48rem; background: white; color: #111; padding: 2rem; border: 1px solid #ddd; border-radius: .75rem; font-size: 14px; }
        .st-sheet h2 { font-size: 20px; font-weight: 700; }
        .st-sheet table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
        .st-sheet td { padding: .4rem .5rem; border-bottom: 1px solid #eee; vertical-align: top; }
        .st-sheet td:first-child { width: 35%; color: #555; }
        .st-sign { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-top: 3rem; text-align: center; }
        .st-sign div { border-top: 1px solid #999; padding-top: .4rem; margin-top: 3rem; }
        @media print {
            @page { size: A5 landscape; margin: 10mm; }
            .fi-sidebar, .fi-topbar, .fi-header, .st-noprint { display: none !important; }
            .fi-main, .fi-page, body { padding: 0 !important; margin: 0 !important; background: white !important; }
            .st-sheet { border: 0; padding: 0; max-width: none; }
        }
    </style>

    <div class="st-noprint" style="display:flex; gap:.5rem">
        <x-filament::button icon="heroicon-o-printer" onclick="window.print()">Cetak</x-filament::button>
        <x-filament::button color="gray" tag="a" :href="\App\Filament\App\Resources\Hauling\Trips\TripResource::getUrl()">Kembali ke daftar</x-filament::button>
    </div>

    <div class="st-sheet">
        <div style="display:flex; justify-content:space-between; align-items:flex-start">
            <div>
                <h2>SURAT TUGAS ANGKUTAN</h2>
                <div>{{ \Filament\Facades\Filament::getTenant()->name }}</div>
            </div>
            <div style="text-align:right">
                <div style="font-weight:700; font-size:16px">{{ $t->number }}</div>
                <div>{{ $t->date->translatedFormat('j F Y') }}</div>
            </div>
        </div>
        <table>
            <tr><td>Sopir</td><td><b>{{ $t->driver->label }}</b></td></tr>
            <tr><td>Truk</td><td>{{ $t->truck->label }} · {{ $t->truck->plate }}</td></tr>
            <tr><td>Rute</td><td>{{ $t->route->origin->name }} → {{ $t->route->destination->name }} ({{ (float) $t->km }} km)</td></tr>
            <tr><td>Pelanggan</td><td>{{ $t->customer->name }}</td></tr>
            <tr><td>No. DO</td><td>{{ $t->do_number ?: '–' }}</td></tr>
            <tr><td>Standar solar</td><td>{{ number_format($t->standard_liters, 0, ',', '.') }} liter</td></tr>
            <tr><td>Uang jalan diterima</td><td><b>Rp {{ number_format($t->advance, 0, ',', '.') }}</b> (dipotong dari upah Rp {{ number_format($t->wage, 0, ',', '.') }})</td></tr>
            <tr><td>Netto timbangan tambang</td><td>{{ $t->pit_kg ? number_format($t->pit_kg, 0, ',', '.').' kg' : '……………………… kg' }}</td></tr>
            <tr><td>Netto timbangan tujuan</td><td>{{ $t->destination_kg ? number_format($t->destination_kg, 0, ',', '.').' kg' : '……………………… kg' }}</td></tr>
        </table>
        <div class="st-sign">
            <div>Admin</div><div>Sopir</div><div>Petugas timbangan</div>
        </div>
    </div>
</x-filament-panels::page>
