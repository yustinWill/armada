import { Link, router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { AlertTriangle, ArrowDown, ArrowRight, Ban, Check, Loader2, Minus, Plus, Search, Trash2, UserPlus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { num, rp, today } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'
import { PAYMENT_TONE, SALE_LEGEND, statusClass, VoidDialog, type Payment, type SaleRow } from './parts'
import { useCan } from '@/lib/can'
import { LegendHead } from '@/components/status-legend'

type Item = { id: number; code: string; name: string; price: number; buy: number; onHand: number }
type Buyer = Option & { code: string; credit: number }
type Line = { id: number; qty: number }
type Props = { date: string; items: Item[]; buyers: Buyer[]; payments: Record<Payment, string>; sales: SaleRow[] }

const KEYS: Record<Payment, string> = { cash: 'F6', credit: 'F7' }
const SHOWN = 48
// a phone or tablet: no keys to hint at, and focusing the search after each tap would pop up the on-screen keyboard
const KEYBOARD = window.matchMedia('(pointer: fine)').matches

/** "3*teh rio" → qty 3, words ["TEH", "RIO"]. */
function parse(search: string) {
  const m = search.match(/^\s*(\d+(?:[.,]\d+)?)\s*\*\s*(.*)$/)
  const text = (m ? m[2] : search).trim().toUpperCase()
  return { qty: m ? Number(m[1].replace(',', '.')) : 1, text, words: text.split(/\s+/).filter(Boolean) }
}

export default function Kasir({ date, items, buyers, payments, sales }: Props) {
  const can = useCan()
  const [search, setSearch] = useState('')
  const [active, setActive] = useState(0)
  const [lines, setLines] = useState<Line[]>([])
  const [buyer, setBuyer] = useState<number | null>(null)
  const [payment, setPayment] = useState<Payment>('cash')
  const [saving, setSaving] = useState(false)
  const [addingBuyer, setAddingBuyer] = useState(false)
  const [voiding, setVoiding] = useState<SaleRow | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const buyerRef = useRef<HTMLDivElement>(null)

  const byId = useMemo(() => new Map(items.map(i => [i.id, i])), [items])
  const query = parse(search)
  const matches = useMemo(() => {
    if (!query.words.length) return items
    const hits = items.filter(i => query.words.every(w => `${i.code} ${i.name.toUpperCase()}`.includes(w)))
    const exact = hits.findIndex(i => i.code === query.text)
    return exact > 0 ? [hits[exact], ...hits.filter((_, n) => n !== exact)] : hits
  }, [items, query.text])
  const total = lines.reduce((s, l) => s + l.qty * (byId.get(l.id)?.price ?? 0), 0)
  const who = buyers.find(b => b.value === buyer)

  const focusSearch = () => searchRef.current?.focus()
  const cartRef = useRef<HTMLDivElement>(null)
  const [cartSeen, setCartSeen] = useState(false)
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => setCartSeen(e.isIntersecting), { threshold: 0.3 })
    cartRef.current && o.observe(cartRef.current)
    return () => o.disconnect()
  }, [])
  const add = (item: Item, qty = 1) => {
    setLines(ls => ls.some(l => l.id === item.id) ? ls.map(l => (l.id === item.id ? { ...l, qty: l.qty + qty } : l)) : [...ls, { id: item.id, qty }])
    setSearch('')
    setActive(0)
    KEYBOARD && focusSearch()
  }
  const setQty = (id: number, qty: number) => setLines(ls => (qty > 0 ? ls.map(l => (l.id === id ? { ...l, qty } : l)) : ls.filter(l => l.id !== id)))
  const pickBuyer = (id: number | null) => {
    setBuyer(id)
    id || setPayment('cash')
  }
  const choosePayment = (p: Payment) => (p === 'cash' || buyer ? setPayment(p) : toast.warning('Kredit perlu pembeli. Pilih pembeli dulu (F4).'))
  const clear = () => {
    setLines([])
    pickBuyer(null)
    setSearch('')
    KEYBOARD && focusSearch()
  }

  const save = () => {
    if (saving) return
    if (!lines.length) return void toast.warning('Belum ada barang.')
    if (payment !== 'cash' && !buyer) return void toast.warning('Kredit perlu pembeli.')
    router.post(route('kantin.kasir.store'), { date, contact_id: buyer, payment, lines: lines.map(l => ({ item_id: l.id, qty: l.qty })) }, {
      preserveScroll: true,
      onStart: () => setSaving(true),
      onFinish: () => setSaving(false),
      onSuccess: clear,
      onError: errors => toast.error(Object.values(errors)[0]),
    })
  }

  // the cashier's keys work anywhere on the page
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = e => {
    const map: Record<string, () => void> = {
      F2: focusSearch,
      F4: () => buyerRef.current?.querySelector('input')?.focus(),
      F6: () => choosePayment('cash'),
      F7: () => choosePayment('credit'),
      F9: save,
    }
    const run = (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) ? save : map[e.key]
    if (run && !addingBuyer && !voiding) {
      e.preventDefault()
      run()
    }
  }
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  const onSearchKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(a => Math.max(0, Math.min(Math.min(matches.length, SHOWN) - 1, a + (e.key === 'ArrowDown' ? 1 : -1))))
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      const item = query.words.length ? matches[active] : undefined
      item ? add(item, query.qty) : query.words.length && toast.warning(`Barang "${query.text}" tidak ditemukan.`)
    } else if (e.key === 'Escape') {
      setSearch('')
    }
  }

  const daySum = sales.reduce((s, x) => s + x.total, 0)

  return (
    <AppLayout
      title="Kasir"
      active="Harian"
      description={KEYBOARD ? <>Ketik kode atau nama lalu <Kbd>Enter</Kbd>. <Kbd>3*</Kbd>teh = 3 sekaligus. <Kbd>F9</Kbd> simpan.</> : 'Ketuk barang untuk menambah. 3*teh = 3 sekaligus.'}
      actions={
        <Input type="date" value={date} max={today()} aria-label="Tanggal"
          onChange={e => e.target.value && router.get(location.pathname, { date: e.target.value }, { preserveState: true, preserveScroll: true, replace: true })} className="w-40" />
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <Card className="gap-3 py-4">
          <CardContent className="grid gap-3 px-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
              <Input ref={searchRef} autoFocus={KEYBOARD} value={search} onKeyDown={onSearchKey} onChange={e => (setSearch(e.target.value), setActive(0))}
                placeholder={KEYBOARD ? 'Cari barang… (F2)' : 'Cari barang…'} aria-label="Cari barang" autoComplete="off" className="h-12 pl-10 text-lg md:text-lg" />
              {query.qty !== 1 && <span className="absolute top-1/2 right-3 -translate-y-1/2 rounded bg-primary px-2 py-0.5 text-sm font-semibold text-primary-foreground">× {num(query.qty, 2)}</span>}
            </div>
            {/* two across on a phone; its own scroll only beside the cart, a phone scrolls the page */}
            <div className="grid auto-rows-max grid-cols-2 gap-2 p-0.5 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] lg:max-h-[62vh] lg:overflow-y-auto">
              {matches.slice(0, SHOWN).map((i, n) => (
                <button key={i.id} type="button" onClick={() => add(i, query.qty)}
                  className={cn('flex min-h-22 flex-col gap-0.5 rounded-lg border bg-background p-2.5 text-left transition hover:border-primary active:scale-[.98]',
                    n === active && query.words.length > 0 && 'border-primary ring-2 ring-primary/30')}>
                  <b className="text-sm leading-tight">{i.name}</b>
                  <span className="text-[11px] text-muted-foreground">{i.code}</span>
                  <span className={cn('text-[11px] text-muted-foreground', i.onHand <= 0 && 'text-destructive')}>stok {num(i.onHand, 2)}</span>
                  <span className="mt-auto font-semibold tabular-nums">{rp(i.price)}</span>
                </button>
              ))}
              {matches.length === 0 && <p className="col-span-full py-8 text-center text-sm text-muted-foreground">Tidak ada barang yang cocok dengan "{query.text}".</p>}
            </div>
            {matches.length > SHOWN && <p className="text-xs text-muted-foreground">{num(matches.length - SHOWN)} barang lain: ketik lebih spesifik.</p>}
          </CardContent>
        </Card>

        <Card ref={cartRef} className="scroll-mt-18 gap-4 py-4 lg:sticky lg:top-18">
          <CardContent className="grid gap-4 px-4">
            <Field label={KEYBOARD ? 'Pembeli (F4)' : 'Pembeli'} hint={who ? owes(who) : 'Kosongkan untuk umum (tunai).'}>
              <div className="flex gap-2">
                <div ref={buyerRef} className="min-w-0 flex-1">
                  <Pick options={buyers} value={buyer} onChange={v => pickBuyer(v as number | null)} placeholder="Umum (tunai)" />
                </div>
                <Button variant="outline" size="icon" aria-label="Pembeli baru" onClick={() => setAddingBuyer(true)}><UserPlus /></Button>
              </div>
            </Field>

            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Pembayaran">
              {(Object.keys(payments) as Payment[]).map(p => (
                <button key={p} type="button" role="radio" aria-checked={payment === p} disabled={p !== 'cash' && !buyer} onClick={() => choosePayment(p)}
                  className={cn('rounded-lg border px-2 py-2 text-sm font-medium transition disabled:opacity-40',
                    payment === p ? cn(PAYMENT_TONE[p], 'border-current ring-1 ring-current') : 'hover:bg-muted')}>
                  {payments[p]} {KEYBOARD && <span className="block text-[10px] font-normal opacity-60">{KEYS[p]}</span>}
                </button>
              ))}
            </div>

            <div className="grid gap-1 lg:max-h-[40vh] lg:overflow-y-auto">
              {lines.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Belum ada barang.</p>}
              {lines.map(l => {
                const i = byId.get(l.id)!
                return (
                  <div key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-2 border-b py-1.5 text-sm last:border-0">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{i.name}</div>
                      <div className="text-xs text-muted-foreground tabular-nums">{rp(i.price)}</div>
                      {l.qty > i.onHand && <div className="flex items-center gap-1 text-xs text-amber-600"><AlertTriangle className="size-3" /> stok tercatat {num(i.onHand, 2)}</div>}
                      {i.buy > i.price && <div className="flex items-center gap-1 text-xs text-amber-600"><AlertTriangle className="size-3" /> harga beli {rp(i.buy)} &gt; jual</div>}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="icon-xs" aria-label="Kurangi" onClick={() => setQty(l.id, l.qty - 1)}>{l.qty > 1 ? <Minus /> : <Trash2 />}</Button>
                      <Input type="number" min={0} step="any" value={l.qty} aria-label={`Qty ${i.name}`} onChange={e => setQty(l.id, Number(e.target.value))}
                        className="h-7 w-14 px-1 text-center tabular-nums" />
                      <Button variant="outline" size="icon-xs" aria-label="Tambah" onClick={() => setQty(l.id, l.qty + 1)}><Plus /></Button>
                    </div>
                    <div className="text-right font-medium tabular-nums">{rp(l.qty * i.price)}</div>
                  </div>
                )
              })}
            </div>

            <div className="flex items-end justify-between gap-3 rounded-lg bg-muted/60 px-4 py-3">
              <div className="text-sm text-muted-foreground">Total{lines.length > 0 && <> · {lines.length} barang</>}</div>
              <div className="text-4xl font-bold tracking-tight tabular-nums" data-testid="total">{rp(total)}</div>
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Button size="lg" className="h-12 text-base" disabled={saving} onClick={save}>
                {saving ? <Loader2 className="animate-spin" /> : <Check />} Simpan {payments[payment]} {KEYBOARD && <Kbd className="ml-1 border-primary-foreground/40">F9</Kbd>}
              </Button>
              <Button size="lg" variant="outline" className="h-12" onClick={clear} aria-label="Kosongkan"><X /> Kosongkan</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* below the list on a phone, the cart is off screen: its total stays at the bottom and jumps to it */}
      {lines.length > 0 && !cartSeen && (
        <div className="sticky bottom-0 z-30 -mx-4 flex items-center justify-between gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 lg:hidden">
          <div className="min-w-0">
            <div className="text-xs text-muted-foreground">{lines.length} barang</div>
            <div className="text-xl font-bold tabular-nums">{rp(total)}</div>
          </div>
          <Button size="lg" onClick={() => cartRef.current?.scrollIntoView({ behavior: 'smooth' })}>Bayar <ArrowDown /></Button>
        </div>
      )}

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle>Penjualan {new Date(date + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</CardTitle>
          <CardDescription>{sales.length} nota · {rp(daySum)}</CardDescription>
          <CardAction><Button variant="ghost" size="sm" render={<Link href={route('kantin.sales.index', { from: date, until: date })} />}>Penjualan <ArrowRight /></Button></CardAction>
        </CardHeader>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">No.</TableHead><TableHead>Pembeli</TableHead><TableHead>Barang</TableHead><TableHead><LegendHead label="Bayar" items={SALE_LEGEND} /></TableHead>
            <TableHead className="text-right">Total</TableHead><TableHead className="pr-4" />
          </TableRow></TableHeader>
          <TableBody>
            {sales.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Belum ada penjualan di tanggal ini.</TableCell></TableRow>}
            {sales.map(s => (
              <TableRow key={s.id}>
                <TableCell className="pl-4"><Link href={route('kantin.sales.show', s.id)} className="font-mono text-xs underline-offset-2 hover:underline">{s.number}</Link></TableCell>
                <TableCell>{s.buyer ?? <span className="text-muted-foreground">Umum</span>}</TableCell>
                <TableCell className="max-w-md truncate text-muted-foreground" title={s.items}>{s.items}</TableCell>
                <TableCell><span className={statusClass(s.payment)}>{s.status}</span></TableCell>
                <TableCell className="text-right font-medium tabular-nums">{rp(s.total)}</TableCell>
                <TableCell className="pr-4 text-right">
                  {can('approve') && <Button size="icon-sm" variant="ghost" aria-label="Batalkan" className="text-destructive" onClick={() => setVoiding(s)}><Ban /></Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          {sales.length > 0 && <TableFooter><TableRow>
            <TableCell colSpan={4} className="pl-4">Total</TableCell><TableCell className="text-right tabular-nums">{rp(daySum)}</TableCell><TableCell />
          </TableRow></TableFooter>}
        </Table>
      </Card>

      {addingBuyer && <BuyerForm onClose={() => (setAddingBuyer(false), focusSearch())} onAdded={code => {
        setAddingBuyer(false)
        // the reloaded props carry the new contact
        router.reload({ only: ['buyers'], onSuccess: page => pickBuyer((page.props.buyers as Buyer[]).find(b => b.code === code)?.value as number ?? null) })
      }} />}
      <VoidDialog sale={voiding} onClose={() => setVoiding(null)} />
    </AppLayout>
  )
}

const owes = (b: Buyer) => (b.credit > 0 ? `Kredit belum dibayar: ${rp(b.credit)}.` : 'Belum ada utang.')

function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn('rounded border px-1 font-sans text-[11px]', className)}>{children}</kbd>
}

function BuyerForm({ onClose, onAdded }: { onClose: () => void; onAdded: (code: string) => void }) {
  const form = useForm({ code: '', name: '', role: 'staff' })
  const roles = [{ value: 'staff', label: 'Karyawan' }, { value: 'driver', label: 'Sopir' }, { value: 'mechanic', label: 'Mekanik' }]

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pembeli baru</DialogTitle>
          <DialogDescription>Masuk ke Kontak, dan langsung dipilih di kasir.</DialogDescription>
        </DialogHeader>
        <form id="buyer-form" className="grid gap-4 sm:grid-cols-3"
          onSubmit={e => (e.preventDefault(), form.post(route('kantin.kasir.buyer'), { preserveScroll: true, preserveState: true, onSuccess: () => onAdded(form.data.code.toUpperCase()) }))}>
          <Field label="Kode" required error={form.errors.code}>
            <Input autoFocus value={form.data.code} onChange={e => form.setData('code', e.target.value)} placeholder="K-31" />
          </Field>
          <Field label="Nama" required error={form.errors.name} className="sm:col-span-2">
            <Input value={form.data.name} onChange={e => form.setData('name', e.target.value)} />
          </Field>
          <Field label="Peran" required error={form.errors.role}>
            <Select items={roles} value={form.data.role} onValueChange={v => form.setData('role', String(v))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{roles.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="buyer-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Tambah</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
