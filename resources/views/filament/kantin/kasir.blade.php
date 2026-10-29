@php($rp = fn ($v) => 'Rp '.number_format($v, 0, ',', '.'))
<x-filament-panels::page>
    <style>
        .ks-pos { display: grid; grid-template-columns: minmax(0, 1fr) 26rem; gap: 1rem; align-items: start; }
        @media (max-width: 1100px) { .ks-pos { grid-template-columns: 1fr; } }
        .ks-search { width: 100%; font-size: 1.125rem; padding: .7rem .9rem; border-radius: .6rem; border: 1px solid var(--gray-300); background: white; color: inherit; }
        .dark .ks-search { background: var(--gray-900); border-color: var(--gray-700); }
        .ks-search:focus { outline: 2px solid var(--primary-500); border-color: transparent; }
        .ks-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: .5rem; margin-top: .75rem; max-height: 62vh; overflow-y: auto; padding: 2px; }
        .ks-tile { text-align: left; padding: .6rem .7rem; border-radius: .6rem; border: 1px solid var(--gray-200); background: white; cursor: pointer; display: flex; flex-direction: column; gap: .15rem; min-height: 5.2rem; }
        .dark .ks-tile { background: var(--gray-900); border-color: var(--gray-700); }
        .ks-tile:hover, .ks-tile:focus-visible { border-color: var(--primary-500); outline: none; box-shadow: 0 0 0 1px var(--primary-500); }
        .ks-tile:active { transform: scale(.98); }
        .ks-tile b { font-size: .85rem; line-height: 1.15; }
        .ks-tile .ks-sub { font-size: .7rem; color: var(--gray-500); }
        .ks-tile .ks-price { margin-top: auto; font-weight: 600; font-variant-numeric: tabular-nums; }
        .ks-tile .ks-out { color: var(--danger-600); }
        .ks-cart { width: 100%; border-collapse: collapse; font-size: .875rem; }
        .ks-cart td { padding: .4rem .25rem; border-bottom: 1px solid var(--gray-100); vertical-align: middle; }
        .dark .ks-cart td { border-color: var(--gray-800); }
        .ks-cart .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .ks-qty { display: inline-flex; align-items: center; gap: .2rem; }
        .ks-qty button { width: 1.9rem; height: 1.9rem; border-radius: .4rem; border: 1px solid var(--gray-300); font-weight: 700; }
        .dark .ks-qty button { border-color: var(--gray-700); }
        .ks-qty input { width: 3.2rem; text-align: center; border: 1px solid var(--gray-300); border-radius: .4rem; padding: .25rem; background: transparent; }
        .ks-warn { font-size: .7rem; color: var(--warning-600); display: block; }
        .ks-total { display: flex; justify-content: space-between; align-items: baseline; margin: .75rem 0; }
        .ks-total b { font-size: 1.9rem; font-variant-numeric: tabular-nums; }
        .ks-keys { font-size: .75rem; color: var(--gray-500); margin-top: .5rem; }
        .ks-keys kbd { border: 1px solid currentColor; border-radius: 3px; padding: 0 3px; font: inherit; }
        .ks-actions { display: grid; grid-template-columns: 1fr auto; gap: .5rem; }
    </style>

    <div class="ks-pos"
         x-data
         x-on:keydown.window.f9.prevent="$wire.save()"
         x-on:keydown.window.ctrl.enter.prevent="$wire.save()"
         x-on:keydown.window.meta.enter.prevent="$wire.save()"
         x-on:keydown.window.f2.prevent="$refs.search.focus()"
         x-on:kasir-saved.window="$nextTick(() => $refs.search.focus())">
        <x-filament::section>
            <input x-ref="search" class="ks-search" type="search" autofocus autocomplete="off"
                   placeholder="Ketik kode / nama barang, Enter untuk tambah (F2)"
                   wire:model.live.debounce.150ms="search" wire:keydown.enter.prevent="addFirst">
            <div class="ks-tiles">
                @forelse ($this->shown() as $item)
                    <button type="button" class="ks-tile" wire:key="tile-{{ $item->id }}" wire:click="add({{ $item->id }})">
                        <b>{{ $item->name }}</b>
                        <span class="ks-sub">{{ $item->code }}</span>
                        <span class="ks-sub {{ $item->on_hand <= 0 ? 'ks-out' : '' }}">stok {{ (float) $item->on_hand }}</span>
                        <span class="ks-price">{{ $rp($item->sell_price) }}</span>
                    </button>
                @empty
                    <p class="ks-sub">Tidak ada barang yang cocok dengan "{{ $search }}".</p>
                @endforelse
            </div>
        </x-filament::section>

        <x-filament::section>
            {{ $this->form }}

            <table class="ks-cart" style="margin-top: 1rem">
                @forelse ($cart as $i => $line)
                    @php($item = $this->items[$line['id']])
                    <tr wire:key="line-{{ $line['id'] }}">
                        <td>
                            {{ $item->label }}
                            @if ($line['qty'] > $item->on_hand)
                                <span class="ks-warn">stok tercatat {{ (float) $item->on_hand }}</span>
                            @endif
                            @if ($item->buy_price > $item->sell_price)
                                <span class="ks-warn">harga beli {{ $rp($item->buy_price) }} > harga jual</span>
                            @endif
                        </td>
                        <td class="num">
                            <span class="ks-qty">
                                <button type="button" wire:click="setQty({{ $i }}, {{ $line['qty'] - 1 }})" aria-label="Kurangi">−</button>
                                <input type="number" min="0" step="1" value="{{ (float) $line['qty'] }}" aria-label="Qty"
                                       wire:change="setQty({{ $i }}, $event.target.value)">
                                <button type="button" wire:click="setQty({{ $i }}, {{ $line['qty'] + 1 }})" aria-label="Tambah">+</button>
                            </span>
                        </td>
                        <td class="num">{{ $rp($line['qty'] * $item->sell_price) }}</td>
                    </tr>
                @empty
                    <tr><td class="ks-sub">Belum ada barang. Ketuk barang di kiri atau ketik kodenya.</td></tr>
                @endforelse
            </table>

            <div class="ks-total">
                <span>Total @if ($cart)<small class="ks-sub">· {{ count($cart) }} barang</small>@endif</span>
                <b>{{ $rp($this->total()) }}</b>
            </div>

            <div class="ks-actions">
                <x-filament::button size="xl" wire:click="save" icon="heroicon-o-check">Simpan (F9)</x-filament::button>
                <x-filament::button size="xl" color="gray" wire:click="clear">Kosongkan</x-filament::button>
            </div>
            <p class="ks-keys">Ketik lalu <kbd>Enter</kbd> menambah barang pertama yang cocok. <kbd>F9</kbd> atau <kbd>Ctrl</kbd>+<kbd>Enter</kbd> simpan. <kbd>F2</kbd> ke kotak cari.</p>
        </x-filament::section>
    </div>

    {{ $this->table }}
</x-filament-panels::page>
