import { Link } from '@inertiajs/react'
import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, Search } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { when } from '@/lib/format'

/** `hint`: what the status means, in its chip's tooltip (not a sentence under the title: user, 2026-11-11). */
export type StatusStyle = { label: string; dot: string; tile: string; icon: LucideIcon; hint: string }

/** A status count that filters the board on click; its meaning is in the tooltip. */
export function StatusChip({ label, hint, n, dot, pressed, onClick }: { label: string; hint: string; n: number; dot: string; pressed: boolean; onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<button type="button" aria-pressed={pressed} onClick={onClick}
        className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors', pressed ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted')} />}>
        <span className={cn('size-2.5 rounded-full', dot)} /> {label} <b className="tabular-nums">{n}</b>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{label}: {hint} Klik untuk menyaring.</TooltipContent>
    </Tooltip>
  )
}

export type BoardTile = {
  id: number; title: string; subtitle?: ReactNode; status: string; detail: string; since: string | null
  /** ready but idle for days: tinted amber and counted in its own chip */
  idleLong: boolean
  footer?: ReactNode
  /** the tile opens this (e.g. the job it is on) */
  href?: string
  /** extra text the search matches, e.g. a plate */
  search?: string
}

/** A big fleet shows this many tiles (callers sort what matters first) until "Tampilkan semua"; a search box appears too. */
const LIMIT = 15

const IDLE_TILE = 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10'

/** "What is each one doing now": one tile per mechanic (Papan Mekanik), coloured by status; the counts filter the board. */
export function StatusBoard({ title, statuses, tiles, idleLabel, idleHint }: {
  title: string; statuses: Record<string, StatusStyle>; tiles: BoardTile[]; idleLabel: string; idleHint: string
}) {
  const [only, setOnly] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)
  const idle = tiles.filter(t => t.idleLong).length
  const words = q.toUpperCase().split(/\s+/).filter(Boolean)
  const matching = tiles.filter(t => (!only || (only === 'idleLong' ? t.idleLong : t.status === only))
    && words.every(w => `${t.title} ${t.search ?? ''}`.toUpperCase().includes(w)))
  const shown = all || q ? matching : matching.slice(0, LIMIT)
  const chip = (key: string, label: string, hint: string, n: number, dot: string) => (
    <StatusChip key={key} label={label} hint={hint} n={n} dot={dot} pressed={only === key} onClick={() => setOnly(only === key ? null : key)} />
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <div className="flex flex-wrap gap-2 pt-1">
          {Object.entries(statuses).map(([key, s]) => chip(key, s.label, s.hint, tiles.filter(t => t.status === key).length, s.dot))}
          {idle > 0 && chip('idleLong', idleLabel, idleHint, idle, 'bg-amber-500')}
          {tiles.length > LIMIT && (
            <div className="relative ml-auto">
              <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari…" aria-label={`Cari di ${title}`} className="h-8 w-48 pl-8" />
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {shown.map(t => {
          const s = statuses[t.status]
          const Tile = t.href ? Link : 'div'
          return (
            <Tile key={t.id} href={t.href as string} className={cn('grid gap-2 rounded-lg border p-3', t.idleLong ? IDLE_TILE : s.tile, t.href && 'transition-shadow hover:shadow-md')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{t.title}</div>
                  {t.subtitle && <div className="text-xs text-muted-foreground">{t.subtitle}</div>}
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-background/80 px-2 py-0.5 text-xs font-medium">
                  <s.icon className="size-3.5" /> {s.label}
                </span>
              </div>
              <div className="min-h-8 text-xs">
                <div className="line-clamp-2">{t.detail}</div>
                {t.since && <div className="text-muted-foreground">sejak {when(t.since, { year: false })}</div>}
                {t.idleLong && <div className="mt-0.5 flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400"><AlertTriangle className="size-3.5" /> nganggur</div>}
              </div>
              {t.footer && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-current/10 pt-2 text-xs text-muted-foreground">{t.footer}</div>}
            </Tile>
          )
        })}
        {shown.length === 0 && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">Tidak ada yang cocok.</p>}
        {shown.length < matching.length && (
          <div className="col-span-full flex justify-center">
            <Button variant="outline" size="sm" onClick={() => setAll(true)}>Tampilkan semua ({matching.length})</Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
