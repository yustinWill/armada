import { router, useForm } from '@inertiajs/react'
import { Loader2, Sparkles } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'

/** A period filter that reloads the list. */
export function PeriodFilter({ periods, value, all = 'Semua periode', filters }: { periods: Option[]; value?: string; all?: string | false; filters: Record<string, unknown> }) {
  const items = all === false ? periods : [{ value: '', label: all }, ...periods]
  return (
    <Select items={items} value={value ?? ''} onValueChange={v => router.get(location.pathname, { ...filters, page: undefined, period: String(v) || undefined }, { preserveState: true, replace: true })}>
      <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
      <SelectContent>{items.map(p => <SelectItem key={p.value} value={String(p.value)}>{p.label}</SelectItem>)}</SelectContent>
    </Select>
  )
}

/** "Buat … periode": pick a period and let the server make that period's documents. */
export function GenerateButton({ label, noun, routeName, periods, defaultPeriod }: { label: string; noun: string; routeName: string; periods: Option[]; defaultPeriod?: string }) {
  const [open, setOpen] = useState(false)
  const form = useForm({ period_id: defaultPeriod ?? String(periods[0]?.value ?? '') })
  return <>
    <Button onClick={() => setOpen(true)}><Sparkles /> {label}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>Dibuat dari ritase selesai yang belum masuk {noun}. Yang sudah dibuat tidak diubah.</DialogDescription>
        </DialogHeader>
        <Field label="Periode" error={form.errors.period_id}>
          <Select items={periods} value={form.data.period_id} onValueChange={v => form.setData('period_id', String(v))}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{periods.map(p => <SelectItem key={p.value} value={String(p.value)}>{p.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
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

/** A row of labelled figures at the top of a document. */
export function Figures({ items }: { items: { label: string; value: ReactNode; tone?: 'good' | 'bad'; strong?: boolean; note?: ReactNode }[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(i => (
        <Card key={i.label} size="sm">
          <CardHeader>
            <CardDescription className="text-xs font-medium tracking-wide uppercase">{i.label}</CardDescription>
            <div className={cn('text-xl font-semibold tracking-tight tabular-nums', i.strong && 'text-2xl', i.tone === 'good' && 'text-emerald-600', i.tone === 'bad' && 'text-red-600')}>{i.value}</div>
            {i.note && <p className="text-xs text-muted-foreground">{i.note}</p>}
          </CardHeader>
        </Card>
      ))}
    </div>
  )
}
