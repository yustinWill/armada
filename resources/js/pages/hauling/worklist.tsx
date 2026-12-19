// Not a page: the Hauling Dasbor's "Perlu tindakan" (user, 2026-11-27): what the head of hauling has to decide or chase today,
// as named items (a count alone does not say whom to call), the worst first. Four tiles that are always there, so the card never
// has a blank corner: a kind with nothing to do says so (a calm tick) instead of vanishing.
import { Link } from '@inertiajs/react'
import { ArrowRight, CircleCheck, Fuel, type LucideIcon, Receipt, Send, Truck } from 'lucide-react'
import type { ReactNode } from 'react'
import { Facts } from '@/components/facts'
import { Panel } from '@/components/panel'
import { ago, jt, num, pct, when } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { TruckRow } from './truck-status'

export type Todo = {
  trips: { id: number; number: string; truck: string | null; driver: string | null; since: string }[]
  claims: { id: number; number: string; truck: string | null; driver: string | null; variance: number; excess: number }[]
  invoices: { id: number; number: string; customer: string | null; left: number; late: number }[]
}

const SHOWN = 3

/** `bar` is 0–1: how bad the row is next to its worst possible, drawn under the row. */
type Item = { key: string | number; href: string; main: ReactNode; sub?: ReactNode; end: ReactNode; bar?: number }

function Tile({ icon: Icon, title, ok, count, all, items }: { icon: LucideIcon; title: string; ok: string; count: number; all: string; items: Item[] }) {
  const more = count - Math.min(items.length, SHOWN)
  return (
    <section className="flex flex-col gap-2 rounded-xl bg-muted/40 p-3 ring-1 ring-foreground/5">
      <div className="flex items-center gap-2.5">
        <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', count ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300')}><Icon className="size-4" /></span>
        <h3 className="min-w-0 flex-1 text-sm leading-tight font-medium">{title}</h3>
        <span className={cn('text-2xl font-semibold tracking-tight tabular-nums', !count && 'text-muted-foreground')}>{num(count)}</span>
      </div>
      {count ? (
        <>
          <ul className="grid gap-0.5">
            {items.slice(0, SHOWN).map(i => (
              <li key={i.key}>
                <Link href={i.href} className="grid gap-1 rounded-lg px-2 py-1.5 transition-colors hover:bg-card">
                  <span className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0"><span className="block truncate">{i.main}</span>{i.sub && <span className="block text-xs text-muted-foreground">{i.sub}</span>}</span>
                    <span className="shrink-0 text-right text-xs tabular-nums">{i.end}</span>
                  </span>
                  {i.bar !== undefined && <span className="h-1 rounded-full bg-foreground/5"><span className="block h-full rounded-full bg-amber-400" style={{ width: `${Math.max(6, Math.min(1, i.bar) * 100)}%` }} /></span>}
                </Link>
              </li>
            ))}
          </ul>
          <Link href={all} className="mt-auto px-2 text-xs text-muted-foreground hover:text-foreground">{more > 0 ? `+${num(more)} lainnya` : 'Buka semua'} <ArrowRight className="inline size-3" /></Link>
        </>
      ) : (
        <p className="flex flex-1 items-center gap-2 px-2 py-4 text-sm text-muted-foreground"><CircleCheck className="size-4 shrink-0 text-emerald-600" /> {ok}</p>
      )}
    </section>
  )
}

const who = (truck: string | null, driver: string | null) => <><b className="font-semibold">{truck ?? '–'}</b>{driver && <span className="text-muted-foreground"> · {driver}</span>}</>

export function Worklist({ todo, trucks, counts }: { todo: Todo; trucks: TruckRow[]; counts: { late: number; over: number; overdue: number } }) {
  const parked = trucks.filter(t => t.idleLong || t.stuck)
  const worst = Math.max(0.01, ...todo.claims.map(c => c.variance))
  return (
    <Panel title="Perlu tindakan" explain="Yang harus diputuskan atau ditagih hari ini, terburuk dulu, tiga teratas tiap jenis: klaim solar di atas toleransi (setujui atau potong; batang = seberapa jauh di atas standar), surat tugas yang berangkat lebih dari 24 jam lalu tanpa tiba, tagihan lewat jatuh tempo (batang = lama telatnya, penuh di 30 hari), dan truk yang siap tapi tidak jalan 3 hari atau surat tugasnya belum ditutup 2 hari. Tidak tergantung periode.">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Tile icon={Fuel} title="Klaim solar di atas toleransi" ok="Semua klaim dalam toleransi." count={counts.over} all={route('hauling.fuel-claims.index', { tab: 'pending' })}
          items={todo.claims.map(c => ({ key: c.id, href: route('hauling.fuel-claims.show', c.id), main: who(c.truck, c.driver), sub: c.number, bar: c.variance / worst,
            end: <><span className="font-semibold text-red-600">{pct(c.variance, 0)}</span><div className="text-muted-foreground">{jt(c.excess)} lebih</div></> }))} />
        <Tile icon={Send} title="Surat tugas belum tiba >24 jam" ok="Semua surat tugas tiba tepat waktu." count={counts.late} all={route('hauling.trips.index', { tab: 'open' })}
          items={todo.trips.map(t => ({ key: t.id, href: route('hauling.trips.show', t.id), main: who(t.truck, t.driver), sub: t.number, end: <span className="font-semibold text-red-600">{ago(t.since)}</span> }))} />
        <Tile icon={Receipt} title="Tagihan lewat jatuh tempo" ok="Tidak ada tagihan yang telat." count={counts.overdue} all={route('hauling.invoices.index', { status: 'open' })}
          items={todo.invoices.map(i => ({ key: i.id, href: route('hauling.invoices.show', i.id), main: <b className="font-semibold">{i.customer ?? '–'}</b>, sub: i.number, bar: i.late / 30,
            end: <><span className="font-semibold">{jt(i.left)}</span><div className={cn('font-medium', i.late > 14 ? 'text-red-600' : 'text-amber-700')}>telat {num(i.late)} hari</div></> }))} />
        <Tile icon={Truck} title="Truk perlu dilihat" ok="Semua truk jalan atau terpakai." count={parked.length} all={route('hauling.trucks.status', { status: parked.every(t => t.idleLong) ? 'idleLong' : parked.every(t => t.stuck) ? 'stuck' : undefined })}
          items={parked.map(t => ({ key: t.id, href: route('hauling.trucks.show', { truck: t.id }), main: <b className="font-semibold">{t.code}</b>, sub: <Facts text={t.detail} />,
            end: <><span className="font-semibold text-amber-700">{t.idleLong ? 'nganggur' : 'belum ditutup'}</span>{t.since && <div className="text-muted-foreground">sejak {when(t.since, { year: false })}</div>}</> }))} />
      </div>
    </Panel>
  )
}
