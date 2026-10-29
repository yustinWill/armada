{{-- $items: goods whose buy price is above the sell price (App\Services\Kantin\Report::overpriced) --}}
@if ($items->isNotEmpty())
    <x-filament::callout color="warning" icon="heroicon-o-exclamation-triangle"
        heading="{{ $items->count() }} barang harga beli lebih tinggi dari harga jual">
        <x-slot name="description">
            Di sheet, harga beli kadang ditulis per pak/dus sedangkan harga jual per pcs, jadi HPP dan laba kotor barang ini salah.
            Perbaiki harga beli per pcs (atau harga jual) di Barang:
            @foreach ($items as $item)
                <a href="{{ \App\Filament\App\Resources\Shared\Items\ItemResource::getUrl('view', ['record' => $item]) }}" style="text-decoration: underline">{{ $item->label }}</a>
                (beli Rp {{ number_format($item->buy_price, 0, ',', '.') }}, jual Rp {{ number_format($item->sell_price, 0, ',', '.') }}){{ $loop->last ? '.' : ',' }}
            @endforeach
        </x-slot>
    </x-filament::callout>
@endif
