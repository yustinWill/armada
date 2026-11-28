// Not a page: the Hauling activity feed, on the Dasbor (latest 6) and on Aktivitas (App\Services\Hauling\Activity).
import { Link } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { ArrowRight, Ban, Check, Fuel, Gauge, History, Lock, type LucideIcon, MapPinCheck, Pencil, Scissors, Trash2, Truck } from 'lucide-react'
import { Facts } from '@/components/facts'
import { InfoTip } from '@/components/info-tip'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ago, clock, dayLabel, stamp, zoneName } from '@/lib/format'
import { cn } from '@/lib/utils'

export type Activity = { kind: string; doc: string; detail: string; who: string | null; href: string | null; at: string }

const Row = ({ href, children, ...rest }: { href: string | null; className?: string; title?: string; children: ReactNode }) =>
  href ? <Link href={href} {...rest}>{children}</Link> : <div {...rest}>{children}</div>

/** Each kind of event: its label, icon and colour (the legend says which is which). */
export const KIND: Record<string, [string, LucideIcon, string, string]> = {
  berangkat: ['Berangkat', Truck, 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300', 'admin pit menerbitkan surat tugas'],
  tiba: ['Tiba', MapPinCheck, 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300', 'admin pelabuhan mencatat netto tujuan dan solar'],
  batal: ['Batal', Ban, 'bg-zinc-200 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300', 'surat tugas dibatalkan kepala'],
  klaim: ['Klaim solar', Fuel, 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300', 'klaim solar sopir dicatat, menunggu keputusan'],
  setuju: ['Disetujui', Check, 'bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300', 'kepala menyetujui klaim tanpa potongan'],
  potong: ['Dipotong', Scissors, 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300', 'kelebihan klaim dipotong dari slip sopir'],
  cek: ['Cek tangki', Gauge, 'bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300', 'isi tangki dibaca, estimasi solar mulai dari sini'],
  ubah: ['Diubah', Pencil, 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300', 'data yang sudah dicatat diubah: nilai lama → baru'],
  hapus: ['Dihapus', Trash2, 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300', 'data dihapus'],
  kunci: ['Penguncian', Lock, 'bg-slate-200 text-slate-800 dark:bg-slate-500/20 dark:text-slate-200', 'tanggal penguncian diubah: data sampai tanggal itu terkunci'],
}

export const KindBadge = ({ kind }: { kind: string }) => {
  const [label, Icon, tone] = KIND[kind] ?? [kind, History, 'bg-muted text-muted-foreground', '']
  return <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', tone)}><Icon className="size-3.5" /> {label}</span>
}

/**
 * Aktivitas terbaru as a timeline (user, 2026-11-26: a more appealing look): an icon node per event on a thin line, the
 * document and what happened beside it, the time on the right, grouped by day; the ⓘ by the title explains the colours.
 */
export function ActivityFeed({ items, rows, all }: { items: Activity[]; rows?: number; all?: string }) {
  const shown = rows ? items.slice(0, rows) : items
  // consecutive events of one day share a heading
  const days = shown.reduce<{ day: string; list: Activity[] }[]>((acc, a) => {
    const day = dayLabel(a.at)
    acc.at(-1)?.day === day ? acc.at(-1)!.list.push(a) : acc.push({ day, list: [a] })
    return acc
  }, [])
  return (
    <Card size="sm" className="h-full gap-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-4" /> Aktivitas terbaru
          <InfoTip label="Arti warna">
            <span className="grid grid-cols-[auto_1fr] items-center justify-items-start gap-x-3 gap-y-2 py-1">
              {Object.entries(KIND).map(([k, [, , , what]]) => <span key={k} className="contents"><KindBadge kind={k} /><span>{what}</span></span>)}
            </span>
          </InfoTip>
        </CardTitle>
        {all && <CardAction><Link href={all} className="text-xs text-muted-foreground hover:text-foreground">Lihat semua <ArrowRight className="inline size-3" /></Link></CardAction>}
      </CardHeader>
      <CardContent>
        {shown.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Belum ada aktivitas.</p>}
        {days.map(({ day, list }) => (
          <div key={day} className="mb-1 last:mb-0">
            <div className="pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{day}</div>
            <ul>
              {list.map((a, i) => {
                const [label, Icon, tone] = KIND[a.kind] ?? [a.kind, History, 'bg-muted text-muted-foreground', '']
                return (
                  <li key={i} className="relative">
                    {/* the line runs from this node to the next; a deleted record has no page to open */}
                    {i < list.length - 1 && <span className="absolute top-9 bottom-0 left-[1.1rem] w-px bg-border" />}
                    <Row href={a.href} className={cn('flex gap-3 rounded-lg px-1 py-1.5', a.href && 'hover:bg-muted/50')} title={`${a.doc} · ${a.detail}`}>
                      <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', tone)}><Icon className="size-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <b className={cn('truncate font-medium', (a.kind === 'batal' || a.kind === 'hapus') && 'line-through')}>{a.doc}</b>
                          <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums" title={`${stamp(a.at)} · ${ago(a.at)}`}>
                            {dayLabel(a.at) === 'Hari ini' ? clock(a.at) : stamp(a.at, { year: false, zone: false })}
                          </span>
                        </span>
                        <Facts text={a.detail} className="mt-0.5 text-sm text-muted-foreground" />
                        <span className="mt-0.5 block text-xs text-muted-foreground/80"><span className="font-medium text-foreground/70">{label}</span>{a.who && ` · ${a.who}`}</span>
                      </span>
                    </Row>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
