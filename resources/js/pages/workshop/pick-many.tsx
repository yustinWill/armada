import { Combobox, ComboboxChip, ComboboxChips, ComboboxChipsInput, ComboboxContent, ComboboxEmpty, ComboboxItem, ComboboxList, ComboboxValue, useComboboxAnchor } from '@/components/ui/combobox'
import { listed, type Option } from '@/types'

// ponytail: a multi-select twin of components/pick.tsx, kept in workshop until another area needs it (then move it to components/).
/** A searchable multi-picker for "[CODE] Name" options; value is the list of picked ids. */
export function PickMany({ options, value, onChange, placeholder, invalid }: {
  options: Option[]
  value: Option['value'][]
  onChange: (value: Option['value'][]) => void
  placeholder?: string
  invalid?: boolean
}) {
  const anchor = useComboboxAnchor()
  const shown = listed(options, o => value.some(v => String(v) === String(o.value)))
  const selected = shown.filter(o => value.some(v => String(v) === String(o.value)))

  return (
    <Combobox
      multiple
      autoHighlight
      items={shown}
      value={selected}
      onValueChange={(os: Option[]) => onChange(os.map(o => o.value))}
      itemToStringLabel={(o: Option) => o.label}
      isItemEqualToValue={(a: Option, b: Option) => a.value === b.value}
    >
      <ComboboxChips ref={anchor} aria-invalid={invalid || undefined} className="w-full">
        <ComboboxValue>
          {(os: Option[]) => os.map(o => <ComboboxChip key={o.value}>{o.label.replace(/^\[[^\]]+\]\s*/, '')}</ComboboxChip>)}
        </ComboboxValue>
        <ComboboxChipsInput placeholder={selected.length ? '' : (placeholder ?? 'Cari…')} aria-invalid={invalid || undefined} />
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>Tidak ditemukan.</ComboboxEmpty>
        <ComboboxList>
          {(o: Option) => <ComboboxItem key={o.value} value={o}>{o.label}</ComboboxItem>}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
