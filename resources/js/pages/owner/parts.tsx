import { Kpi } from '@/components/kpi'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
// Shared parts of the owner pages (not a page): the layout wrapper, KPI tiles, money cells and the report table.
import { Link, router, usePage } from '@inertiajs/react'
import { ArrowRight, ChevronDown, ChevronRight, Search } from 'lucide-react'
import { Fragment, type ReactNode, useState } from 'react'
import { Card, CardDescription, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'
import { LegendHead, type LegendItem } from '@/components/status-legend'

export type OwnerProps = { periods: Option[]; period: string | null; scope: ScopeValue; choices: PeriodChoice[] }

/**
 * AppLayout for /pemilik: no company, the owner menu comes in as the page's `nav` prop, plus a period picker
 * (the top bar's Semua · Hauling · Bengkel · Kantin tabs open each company).
 */
export function OwnerLayout({ title, description, hideTitle, active, withPeriod = true, actions, children }: {
  title: string; description?: ReactNode; hideTitle?: boolean; active: string; withPeriod?: boolean; actions?: ReactNode; children: ReactNode
}) {
  return (
    <AppLayout title={title} description={description} hideTitle={hideTitle} active={active} actions={actions || withPeriod ? <>{actions}{withPeriod && <OwnerPeriodPicker />}</> : undefined}>
      {children}
    </AppLayout>
  )
}

/** Per periode or Per bulan (the owner's picker); a page with sections for both bases puts it in the header of the section it governs. */
export function OwnerPeriodPicker() {
  const { scope, choices } = usePage<OwnerProps>().props
  return <PeriodPicker value={scope} periods={choices} modes={['period', 'month']} onPick={q => router.get(window.location.pathname, q.view === 'range' && q.from ? { bulan: q.from.slice(0, 7) } : { periode: q.period }, { preserveScroll: true })} />
}

export const COMPANY_TONE: Record<string, string> = {
  HL: 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300',
  WS: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  KT: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
}

export const Co = ({ code }: { code: string }) => <span className={cn('rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold', COMPANY_TONE[code])}>{code}</span>

/** Money that turns red below zero. */
export const Signed = ({ v }: { v: number }) => <span className={cn('tabular-nums', v < 0 && 'text-red-600 dark:text-red-400')}>{rp(v)}</span>

/** A KPI tile; with `href` the whole tile opens where its number comes from. */
export const Stat = Kpi

export function useOwnerRoute() {
  const { period } = usePage<OwnerProps>().props
  return (name: string, extra: Record<string, string> = {}) => route(name, { ...(period ? { periode: period } : {}), ...extra })
}

export type Col<T> = {
  key: string
  label: string
  legend?: readonly LegendItem[]
  num?: boolean
  /** sum this column in group rows and the footer: true = money, or a formatter */
  total?: boolean | ((n: number) => ReactNode)
  cell?: (r: T) => ReactNode
  className?: string
}

const value = (r: object, key: string) => (r as Record<string, unknown>)[key]

/**
 * The report table every owner list uses: a search box, optional groups (a subtotal row that folds its lines)
 * and a grand total. Pass `rows` for a flat table or `groups` for a grouped one.
 */
export function ReportTable<T extends object>({ cols, rows, groups, search = 'Cari…', empty = 'Tidak ada data.', tools }: {
  cols: Col<T>[]; rows?: T[]; groups?: { key: string; label: ReactNode; text: string; rows: T[] }[]; search?: string; empty?: string; tools?: ReactNode
}) {
  // a link can open the table already searched (?cari=), e.g. one truck from the Ringkasan
  const [q, setQ] = useState(() => new URLSearchParams(window.location.search).get('cari') ?? '')
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const needle = q.trim().toLowerCase()
  const match = (r: T) => !needle || Object.values(r).some(v => (typeof v === 'string' || typeof v === 'number') && String(v).toLowerCase().includes(needle))
  const shown = (groups ?? [{ key: '', label: '', text: '', rows: rows ?? [] }])
    .map(g => ({ ...g, rows: needle && g.text.toLowerCase().includes(needle) ? g.rows : g.rows.filter(match) }))
    .filter(g => g.rows.length)
  const all = shown.flatMap(g => g.rows)
  const sum = (list: T[], key: string) => list.reduce((s, r) => s + (Number(value(r, key)) || 0), 0)
  const totals = (list: T[], skipFirst: boolean) => cols.map((c, i) => (i === 0 && skipFirst) ? null : (
    <TableCell key={c.key} className={cn(c.num && 'text-right tabular-nums', i === cols.length - 1 && 'pr-4')}>{typeof c.total === 'function' ? c.total(sum(list, c.key)) : c.total ? <Signed v={sum(list, c.key)} /> : null}</TableCell>
  ))
  const line = (r: T, n: number, indent: boolean) => (
    <TableRow key={n}>
      {cols.map((c, i) => (
        <TableCell key={c.key} className={cn(c.num && 'text-right tabular-nums', i === 0 && (indent ? 'pl-9' : 'pl-4'), i === cols.length - 1 && 'pr-4', c.className)}>
          {c.cell ? c.cell(r) : String(value(r, c.key) ?? '')}
        </TableCell>
      ))}
    </TableRow>
  )

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder={search} className="w-64 pl-8" aria-label="Cari" />
        </div>
        {tools}
      </div>
      <Table>
        <TableHeader className="bg-muted/50"><TableRow>
          {cols.map((c, i) => <TableHead key={c.key} className={cn(c.num && 'text-right', i === 0 && 'pl-4', i === cols.length - 1 && 'pr-4')}>{c.legend ? <LegendHead label={c.label} items={c.legend} /> : c.label}</TableHead>)}
        </TableRow></TableHeader>
        <TableBody>
          {all.length === 0 && <TableRow><TableCell colSpan={cols.length} className="py-10 text-center text-muted-foreground">{empty}</TableCell></TableRow>}
          {groups ? shown.map(g => (
            <Fragment key={g.key}>
              <TableRow className="cursor-pointer bg-muted/30 font-semibold hover:bg-muted/60" onClick={() => setClosed(c => ({ ...c, [g.key]: !c[g.key] }))}>
                <TableCell className="pl-4">
                  <span className="inline-flex items-center gap-1">{closed[g.key] ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}{g.label}</span>
                  <span className="ml-2 text-xs font-normal text-muted-foreground">{g.rows.length}</span>
                </TableCell>
                {totals(g.rows, true)}
              </TableRow>
              {!closed[g.key] && g.rows.map((r, n) => line(r, n, true))}
            </Fragment>
          )) : all.map((r, n) => line(r, n, false))}
        </TableBody>
        {all.length > 0 && cols.some(c => c.total) && (
          <TableFooter><TableRow className="font-semibold">
            <TableCell className="pl-4">Total</TableCell>
            {totals(all, true)}
          </TableRow></TableFooter>
        )}
      </Table>
    </Card>
  )
}
