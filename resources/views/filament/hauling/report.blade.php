<x-filament-panels::page>
    @if ($summary = $this->summary())
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(11rem, 1fr)); gap:.75rem">
            @foreach ($summary as $item)
                @php([$label, $value, $color] = $item + [2 => null])
                <x-filament::section compact>
                    <div class="text-sm text-gray-500 dark:text-gray-400">{{ $label }}</div>
                    <div class="text-xl font-semibold" @style(["color: var(--{$color}-500)" => $color])>{{ $value }}</div>
                </x-filament::section>
            @endforeach
        </div>
    @endif

    {{ $this->table }}
</x-filament-panels::page>
