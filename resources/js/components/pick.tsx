import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '@/components/ui/combobox'
import { useMemo, useState } from 'react'
import { listed, type Option } from '@/types'

/** Each typed word must start a word of the label ("AL" finds [AL 01], not Internal or Hauling); if none does, any part may. */
export function matches<T extends Option>(options: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return options
  const has = (o: T, at: (label: string, w: string) => boolean) => words.every(w => at(o.label.toLowerCase(), w))
  const starts = options.filter(o => has(o, (l, w) => l.startsWith(w) || l.includes(' ' + w) || l.includes('[' + w) || l.includes('·' + w)))
  return starts.length ? starts : options.filter(o => has(o, (l, w) => l.includes(w)))
}

/** A searchable picker for "[CODE] Name" options; value is the option's value (an id). */
export function Pick({ id, options, value, onChange, placeholder, invalid }: {
  /** set by Field, so its label points at the search box */
  id?: string
  options: Option[]
  value: Option['value'] | null | undefined
  onChange: (value: Option['value'] | null) => void
  placeholder?: string
  invalid?: boolean
}) {
  const shown = listed(options, o => String(o.value) === String(value ?? ''))
  const selected = shown.find(o => String(o.value) === String(value ?? '')) ?? null
  const [query, setQuery] = useState('')
  // the box showing the picked option's own label lists everything, as when it is opened
  const filtered = useMemo(() => matches(shown, query === selected?.label ? '' : query), [shown, query, selected])

  return (
    <Combobox
      items={shown}
      filteredItems={filtered}
      onInputValueChange={v => setQuery(v)}
      autoHighlight // the first match is highlighted, so Enter picks it
      value={selected}
      onValueChange={(o: Option | null) => onChange(o?.value ?? null)}
      itemToStringLabel={(o: Option) => o.label}
      isItemEqualToValue={(a: Option, b: Option) => a.value === b.value}
    >
      <ComboboxInput id={id} placeholder={placeholder ?? 'Cari…'} aria-invalid={invalid || undefined} className="w-full"
        onKeyDown={e => e.key === 'Enter' && e.preventDefault() /* Enter only picks; it never submits the form around it */} />
      <ComboboxContent>
        <ComboboxEmpty>Tidak ditemukan.</ComboboxEmpty>
        <ComboboxList>
          {(o: Option) => (
            <ComboboxItem key={o.value} value={o}>
              {o.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
