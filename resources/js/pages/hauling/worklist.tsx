// Not a page: the Hauling Dasbor's "Perlu tindakan" (user, 2026-11-27): what the head of hauling has to decide or chase today,
// as named items (a count alone does not say whom to call), the worst first. Nothing shows for a kind with nothing to do.
import { Link } from '@inertiajs/react'
import { ArrowRight, CircleCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { Panel } from '@/components/panel'
import { ago, jt, num, pct, when } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { TruckRow } from './truck-status'

export type Todo = {
  trips: { id: number; number: string; truck: string | null; driver: string | null; since: string }[]
  claims: { id: number; number: string; truck: string | null; driver: string | null; variance: number; excess: number }[]
  invoices: { id: number; number: string; customer: string | null; left: number; late: number }[]
}

type Item = { key: string | number; href: string; main: ReactNode; sub?: ReactNode; end: ReactNode }

function Group({ title, count, all, items, more }: { title: string; count: number; all: string; items: Item[]; more: number }) {
  if (!count) return null
  return (
    <section className="grid gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">{title} <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 tabular-nums dark:bg-amber-500/20 dark:text-amber-300">{num(count)}</span></h3>
        <Link href={all} className="text-xs text-muted-foreground hover:text-foreground">{more > 0 ? `+${num(more)} lainnya` : 'Buka'} <ArrowRight className="inline size-3" /></Link>
      </div>
      <ul className="divide-y rounded-lg border">
        {items.map(i => (
          <li key={i.key}>
            <Link href={i.href} className="flex items-center justify-between gap-3 px-3 py-1.5 text-sm transition-colors hover:bg-muted/60">
              <span className="min-w-0"><span className="block truncate">{i.main}</span>{i.sub && <span className="block truncate text-xs text-muted-foreground">{i.sub}</span>}</span>
              <span className="shrink-0 text-right text-xs tabular-nums">{i.end}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const who = (truck: string | null, driver: string | null) => <><b className="font-semibold">{truck ?? '–'}</b>{driver && <span className="text-muted-foreground"> · {driver}</span>}</>

export function Worklist({ todo, trucks, counts }: { todo: Todo; trucks: TruckRow[]; counts: { late: number; over: number; overdue: number } }) {
  const parked = trucks.filter(t => t.idleLong || t.stuck)
  const empty = !counts.late && !counts.over && !counts.overdue && !parked.length
  return (
    <Panel title="Perlu tindakan" explain="Yang harus diputuskan atau ditagih hari ini, terburuk dulu, lima teratas tiap jenis: klaim solar di atas toleransi (setujui atau potong), surat tugas yang berangkat lebih dari 24 jam lalu tanpa tiba, tagihan lewat jatuh tempo, dan truk yang siap tapi tidak jalan 3 hari atau surat tugasnya belum ditutup 2 hari. Tidak tergantung periode.">
      {empty ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><CircleCheck className="size-4 text-emerald-600" /> Tidak ada yang perlu ditindak.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Group title="Klaim solar di atas toleransi" count={counts.over} all={route('hauling.fuel-claims.index', { tab: 'pending' })} more={counts.over - todo.claims.length}
            items={todo.claims.map(c => ({ key: c.id, href: route('hauling.fuel-claims.show', c.id), main: who(c.truck, c.driver), sub: c.number,
              end: <><span className="font-medium text-red-600">{pct(c.variance, 0)}</span><div className="text-muted-foreground">{jt(c.excess)} lebih</div></> }))} />
          <Group title="Surat tugas belum tiba >24 jam" count={counts.late} all={route('hauling.trips.index', { tab: 'open' })} more={counts.late - todo.trips.length}
            items={todo.trips.map(t => ({ key: t.id, href: route('hauling.trips.show', t.id), main: who(t.truck, t.driver), sub: t.number, end: <span className="font-medium text-red-600">{ago(t.since)}</span> }))} />
          <Group title="Tagihan lewat jatuh tempo" count={counts.overdue} all={route('hauling.invoices.index', { status: 'open' })} more={counts.overdue - todo.invoices.length}
            items={todo.invoices.map(i => ({ key: i.id, href: route('hauling.invoices.show', i.id), main: <b className="font-semibold">{i.customer ?? '–'}</b>, sub: i.number,
              end: <><span className="font-medium">{jt(i.left)}</span><div className={cn('font-medium', i.late > 14 ? 'text-red-600' : 'text-amber-700')}>telat {num(i.late)} hari</div></> }))} />
          <Group title="Truk perlu dilihat" count={parked.length} all={route('hauling.trucks.status')} more={Math.max(0, parked.length - 5)}
            items={parked.slice(0, 5).map(t => ({ key: t.id, href: route('hauling.trucks.show', { truck: t.id }), main: <b className="font-semibold">{t.code}</b>, sub: t.detail,
              end: <><span className="font-medium text-amber-700">{t.idleLong ? 'nganggur' : 'belum ditutup'}</span>{t.since && <div className="text-muted-foreground">sejak {when(t.since, { year: false })}</div>}</> }))} />
        </div>
      )}
    </Panel>
  )
}
