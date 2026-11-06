import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '@/components/ui/combobox'
import { listed, type Option } from '@/types'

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

  return (
    <Combobox
      items={shown}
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
