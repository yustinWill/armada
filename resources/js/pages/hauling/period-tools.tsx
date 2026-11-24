import { router, usePage } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Loader2, FilePlus } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Field } from '@/components/field'
import { KantinDebts, type KantinPerson } from '@/components/kantin-debts'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'


/**
 * "Buat … periode": pick a period and let the server make that period's documents. With `kantin`, the dialog also
 * lists who in that run owes the kantin (the page's optional `kantin` prop, asked for per period) to tick for deduction.
 */
export function GenerateButton({ label, noun, routeName, periods, defaultPeriod, kantin }: {
  label: string; noun: string; routeName: string; periods: Option[]; defaultPeriod?: string; kantin?: boolean
}) {
  const [open, setOpen] = useState(false)
  const form = useForm<{ period_id: string; kantin: number[] }>({ period_id: defaultPeriod ?? String(periods[0]?.value ?? ''), kantin: [] })
  const { kantin: owing, waiting } = usePage<{ kantin?: { period: string; people: KantinPerson[] }; waiting?: Record<string, number> }>().props
  const undecided = waiting?.[form.data.period_id] ?? 0
  const choose = (period: string) => {
    form.setData({ period_id: period, kantin: [] })
    kantin && router.reload({ only: ['kantin'], data: { kantin_period: period } })
  }
  return <>
    <Button onClick={() => (setOpen(true), choose(form.data.period_id))}><FilePlus /> {label}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>Dibuat dari ritase selesai yang belum masuk {noun}. Yang sudah dibuat tidak diubah.</DialogDescription>
        </DialogHeader>
        <Field label="Periode" error={form.errors.period_id}>
          <Select items={periods} value={form.data.period_id} onValueChange={v => choose(String(v))}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{periods.map(p => <SelectItem key={p.value} value={String(p.value)}>{p.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        {undecided > 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          {undecided} klaim solar di periode ini masih menunggu keputusan. Kelebihan yang nanti dipotong masuk {noun} berikutnya, bukan {noun} ini.
        </p>}
        {kantin && (owing?.period === form.data.period_id
          ? <KantinDebts people={owing.people} value={form.data.kantin} onChange={ids => form.setData('kantin', ids)} />
          : <Loader2 className="mx-auto animate-spin text-muted-foreground" />)}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Batal</Button>
          <Button disabled={form.processing} onClick={() => form.post(route(routeName), { onSuccess: () => setOpen(false) })}>
            {form.processing && <Loader2 className="animate-spin" />} Buat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}

/** A row of labelled figures at the top of a document; `href` (e.g. "#servis") makes one jump to the section it sums. */
export function Figures({ items }: { items: { label: string; value: ReactNode; tone?: 'good' | 'bad'; strong?: boolean; note?: ReactNode; href?: string; onClick?: () => void }[] }) {
  return (
    <div className={cn('grid gap-3 sm:grid-cols-2', items.length > 4 ? 'lg:grid-cols-3 xl:grid-cols-6' : 'lg:grid-cols-4')}>
      {items.map(i => {
        const Box = i.onClick ? 'button' : i.href ? 'a' : 'div'
        const link = i.onClick ? { type: 'button' as const, onClick: i.onClick } : { href: i.href }
        return <Box key={i.label} {...link} className={cn('rounded-xl text-left', (i.href || i.onClick) && 'cursor-pointer transition-shadow hover:shadow-md')}>
          <Card size="sm" className="h-full">
            <CardHeader>
              <CardDescription className="text-xs font-medium tracking-wide uppercase">{i.label}</CardDescription>
              <div className={cn('text-xl font-semibold tracking-tight tabular-nums', i.strong && 'text-2xl', i.tone === 'good' && 'text-emerald-600', i.tone === 'bad' && 'text-red-600')}>{i.value}</div>
              {i.note && <p className="text-xs text-muted-foreground">{i.note}</p>}
            </CardHeader>
          </Card>
        </Box>
      })}
    </div>
  )
}
