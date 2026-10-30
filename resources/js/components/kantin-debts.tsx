import { Checkbox } from '@/components/ui/checkbox'
import { rp } from '@/lib/format'

export type KantinPerson = { id: number; label: string; amount: number }

/**
 * A pay run's kantin choice (App\Services\Kantin\Debts): tick the people whose open kantin kredit this run deducts;
 * the rest stays kredit, to be paid in cash or deducted by a later run.
 */
export function KantinDebts({ people, value, onChange }: { people: KantinPerson[]; value: number[]; onChange: (ids: number[]) => void }) {
  if (!people.length) return <p className="text-sm text-muted-foreground">Tidak ada utang kantin di antara mereka.</p>
  const all = value.length === people.length
  const total = people.filter(p => value.includes(p.id)).reduce((t, p) => t + p.amount, 0)

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between text-sm font-medium">
        Potong utang kantin?
        <button type="button" className="text-xs font-normal text-primary hover:underline" onClick={() => onChange(all ? [] : people.map(p => p.id))}>
          {all ? 'Hapus semua centang' : 'Centang semua'}
        </button>
      </div>
      <div className="max-h-56 divide-y overflow-y-auto rounded-md border">
        {people.map(p => (
          <label key={p.id} className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-muted/50">
            <Checkbox checked={value.includes(p.id)} onCheckedChange={on => onChange(on ? [...value, p.id] : value.filter(id => id !== p.id))} />
            <span className="flex-1">{p.label}</span>
            <span className="tabular-nums">{rp(p.amount)}</span>
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {value.length ? `${value.length} orang, ${rp(total)} dipotong di sini dan kreditnya lunas.` : 'Tidak ada yang dipotong.'} Yang tidak dicentang tetap kredit kantin.
      </p>
    </div>
  )
}
