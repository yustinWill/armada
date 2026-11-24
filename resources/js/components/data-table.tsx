import { router } from '@inertiajs/react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { num } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Paginated } from '@/types'
import { LegendHead, StatusLegend, type LegendItem } from '@/components/status-legend'

export type Column<T> = {
  key: string
  label: string
  /** badges this column shows and what they mean: an ⓘ beside the header */
  legend?: readonly LegendItem[]
  align?: 'right'
  /** the server accepts ?sort=<key> */
  sortable?: boolean
  className?: string
  render?: (row: T) => ReactNode
}

/**
 * A server-driven table (App\Support\TableQuery): search, sort and paging change the query string and Inertia
 * reloads only this page's props. `filters` are the current query values the server echoed back.
 */
export function DataTable<T extends { id: number | string }>({ rows, columns, filters, toolbar, searchPlaceholder, actions, empty }: {
  rows: Paginated<T>
  columns: Column<T>[]
  filters: Record<string, string | null | undefined>
  toolbar?: ReactNode
  searchPlaceholder?: string
  actions?: (row: T) => ReactNode
  empty?: ReactNode
}) {
  const [q, setQ] = useState(filters.q ?? '')
  const first = useRef(true)

  const reload = (params: Record<string, string | number | null | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })

  useEffect(() => {
    if (first.current) return void (first.current = false)
    const t = setTimeout(() => reload({ q: q || undefined }), 300)
    return () => clearTimeout(t)
  }, [q])

  const cell = (row: T, c: Column<T>) => c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? '–')

  const sort = (key: string) =>
    reload({ sort: key, dir: filters.sort === key && filters.dir === 'asc' ? 'desc' : 'asc' })

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
        <div className="flex flex-wrap items-center gap-2">{toolbar}</div>
        <div className="relative w-full sm:w-auto">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder={searchPlaceholder ?? 'Cari…'} className="w-full pl-8 sm:w-64" />
        </div>
      </div>
      {/* phone: each row is a card, so a row's actions are never off-screen */}
      <div className="divide-y md:hidden">
        {rows.data.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{empty ?? 'Tidak ada data.'}</p>}
        {rows.data.map(row => (
          <div key={row.id} className="grid gap-2 p-3">
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              {columns.map(c => (
                <div key={c.key} className="min-w-0 tabular-nums">
                  <dt className="text-xs text-muted-foreground">{c.legend ? <LegendHead label={c.label} items={c.legend} /> : c.label}</dt>
                  <dd className="text-sm break-words">{cell(row, c)}</dd>
                </div>
              ))}
            </dl>
            {actions && <div className="flex flex-wrap items-center justify-end gap-2">{actions(row)}</div>}
          </div>
        ))}
      </div>
      <div className="hidden md:block"><Table>
        <TableHeader className="bg-muted/50">
          <TableRow>
            {columns.map(c => (
              <TableHead key={c.key} className={cn('first:pl-4', c.align === 'right' && 'text-right', c.className)}>
                {c.sortable ? (
                  <span className="inline-flex items-center gap-1.5"><button type="button" onClick={() => sort(c.key)} className="inline-flex items-center gap-1 hover:text-foreground pointer-coarse:-my-2 pointer-coarse:py-2">
                    {c.label}
                    {filters.sort === c.key && (filters.dir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                  </button>{c.legend && <StatusLegend items={c.legend} label={c.label} />}</span>
                ) : c.legend ? <LegendHead label={c.label} items={c.legend} /> : c.label}
              </TableHead>
            ))}
            {/* the buttons stay in view when the columns scroll sideways */}
            {actions && <TableHead className="sticky right-0 bg-muted pr-4" />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.data.length === 0 && (
            <TableRow><TableCell colSpan={columns.length + (actions ? 1 : 0)} className="py-10 text-center text-muted-foreground">{empty ?? 'Tidak ada data.'}</TableCell></TableRow>
          )}
          {rows.data.map(row => (
            <TableRow key={row.id}>
              {columns.map(c => (
                <TableCell key={c.key} className={cn('first:pl-4', c.align === 'right' && 'text-right tabular-nums', c.className)}>
                  {cell(row, c)}
                </TableCell>
              ))}
              {actions && <TableCell className="sticky right-0 bg-card pr-4 text-right whitespace-nowrap"><div className="inline-flex items-center justify-end gap-2">{actions(row)}</div></TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t p-3 text-sm text-muted-foreground">
        <span>{rows.total ? `Menampilkan ${num(rows.from)}–${num(rows.to)} dari ${num(rows.total)}` : 'Tidak ada data'}</span>
        <div className="flex items-center gap-2">
          <Select items={[25, 50, 100].map(n => ({ value: String(n), label: `${n} / halaman` }))} value={String(rows.per_page)}
            onValueChange={v => reload({ per_page: String(v) })}>
            <SelectTrigger size="sm"><SelectValue /></SelectTrigger>
            <SelectContent>{[25, 50, 100].map(n => <SelectItem key={n} value={String(n)}>{n} / halaman</SelectItem>)}</SelectContent>
          </Select>
          <Button variant="outline" size="icon-sm" disabled={rows.current_page <= 1} onClick={() => reload({ page: rows.current_page - 1 })} aria-label="Sebelumnya"><ChevronLeft /></Button>
          <span className="tabular-nums">{rows.current_page} / {rows.last_page}</span>
          <Button variant="outline" size="icon-sm" disabled={rows.current_page >= rows.last_page} onClick={() => reload({ page: rows.current_page + 1 })} aria-label="Berikutnya"><ChevronRight /></Button>
        </div>
      </div>
    </Card>
  )
}
