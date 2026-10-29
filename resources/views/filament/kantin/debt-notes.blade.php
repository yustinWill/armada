@php($rp = fn ($v) => 'Rp '.number_format($v, 0, ',', '.'))
<table style="width: 100%; font-size: .875rem; border-collapse: collapse">
    @foreach ($sales as $s)
        <tr style="border-bottom: 1px solid var(--gray-200)">
            <td style="padding: .4rem 0; white-space: nowrap">{{ $s->number }}<br><small style="color: var(--gray-500)">{{ $s->date->translatedFormat('j M Y') }}</small></td>
            <td style="padding: .4rem .5rem">{{ $s->lines->map(fn ($l) => $l->item->name.' ×'.(float) $l->qty)->join(', ') }}</td>
            <td style="padding: .4rem 0"><x-filament::badge :color="\App\Models\Kantin\Sale::COLORS[$s->payment]">{{ \App\Models\Kantin\Sale::PAYMENTS[$s->payment] }}</x-filament::badge></td>
            <td style="padding: .4rem 0; text-align: right; font-weight: 600; white-space: nowrap">{{ $rp($s->total) }}</td>
        </tr>
    @endforeach
    @foreach ($other as $d)
        <tr style="border-bottom: 1px solid var(--gray-200)">
            <td style="padding: .4rem 0">{{ $d->date->translatedFormat('j M Y') }}</td>
            <td style="padding: .4rem .5rem" colspan="2">{{ $d->note ?? $d->source }}</td>
            <td style="padding: .4rem 0; text-align: right; font-weight: 600">{{ $rp($d->amount) }}</td>
        </tr>
    @endforeach
</table>
