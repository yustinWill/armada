import { Link, useForm } from '@inertiajs/react'
import { AlertTriangle, ArrowLeft, Check, Download, FileSearch, Loader2, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'

type Row = {
  line: number; code: string; name: string | null; kind: string; unit: string; buy_price: number; sell_price: number; min_stock: number
  action: 'new' | 'update' | 'same'; changes: string[]; onHand: number | null; stock: number | null; diff: number; errors: string[]; warnings: string[]
}
type Result = { file: string; rows: Row[]; errors: number; warnings: number; missing: string[] }
type Props = { date: string; columns: string[]; result: Result | null }

const KINDS: Record<string, string> = { part: 'Suku cadang', service: 'Jasa', goods: 'Barang' }
const ACTION = {
  new: ['Baru', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'],
  update: ['Diubah', 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300'],
  same: ['Sama', 'bg-muted text-muted-foreground'],
} as const
type Filter = 'all' | 'errors' | 'warnings' | 'new' | 'update'

/** Impor Barang & Stok: template → upload → every row checked → apply (ItemImportController). */
export default function ItemImport({ date, columns, result }: Props) {
  const form = useForm<{ file: File | null; date: string }>({ file: null, date })
  const [applying, setApplying] = useState(false)
  const [checkedFile, setCheckedFile] = useState<File | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const fresh = !!result && checkedFile === form.data.file // the preview is of the chosen file
  const rows = (result?.rows ?? []).filter(r => ({
    all: true, errors: r.errors.length > 0, warnings: r.warnings.length > 0, new: r.action === 'new', update: r.action === 'update',
  })[filter])
  const count = (a: Row['action']) => result?.rows.filter(r => r.action === a).length ?? 0
  const send = (apply: boolean) => {
    setApplying(apply)
    form.transform(d => ({ ...d, apply: apply ? 1 : 0 }))
    form.post(route('shared.items.import.store'), {
      forceFormData: true, preserveState: true, preserveScroll: true, onSuccess: () => !apply && setCheckedFile(form.data.file),
    })
  }

  return (
    <AppLayout title="Impor Barang & Stok" active="Persediaan"
      description={<Link href={route('shared.items.index')} className="inline-flex items-center gap-1 hover:text-foreground"><ArrowLeft className="size-3.5" /> Barang & Stok</Link>}>
      <Card>
        <CardHeader>
          <CardTitle>Dari Excel</CardTitle>
          <CardDescription>
            1. Unduh template: isinya barang yang ada sekarang beserta stoknya. 2. Ubah atau tambah baris di Excel (atau pakai ekspor Lark dengan judul kolom yang sama).
            3. Unggah dan periksa: belum ada yang disimpan. 4. Terapkan jika tidak ada error.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Button variant="outline" render={<a href={route('shared.items.import.template')} />}><Download /> Unduh template</Button>
            <Field label="Berkas (.xlsx / .csv)" error={form.errors.file}>
              <Input type="file" accept=".xlsx,.csv" className="w-80" onChange={e => form.setData('file', e.target.files?.[0] ?? null)} />
            </Field>
            <Field label="Tanggal hitung stok" error={form.errors.date}>
              <Input type="date" value={form.data.date} max={date} onChange={e => form.setData('date', e.target.value)} className="w-44" />
            </Field>
            <Button disabled={!form.data.file || form.processing} onClick={() => send(false)}>
              {form.processing && !applying ? <Loader2 className="animate-spin" /> : <FileSearch />} Periksa
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Kolom: {columns.join(', ')}. Hanya Kode yang wajib; sel kosong = nilai sekarang tidak diubah. Kode dicocokkan tanpa spasi dan huruf besar/kecil (HRN12 = HRN 12).
            Stok fisik = hasil hitung pada tanggal hitung: selisihnya dari stok sistem dicatat sebagai saldo awal dengan harga beli baris itu, jadi impor ulang tidak menggandakan stok.
          </p>
        </CardContent>
      </Card>

      {result && (
        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-4">
            <CardTitle>{result.file}: {result.rows.length} baris</CardTitle>
            <CardDescription className="flex flex-wrap gap-x-4 gap-y-1">
              <span>{count('new')} baru · {count('update')} diubah · {count('same')} sama</span>
              {result.errors > 0 && <span className="font-medium text-destructive">{result.errors} baris error: perbaiki di Excel lalu periksa lagi</span>}
              {result.warnings > 0 && <span className="text-amber-700 dark:text-amber-400">{result.warnings} baris perlu dicek</span>}
            </CardDescription>
            {result.missing.map(m => <p key={m} className="text-sm font-medium text-destructive">{m}</p>)}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Tabs value={filter} onValueChange={v => setFilter(v as Filter)}>
                <TabsList>
                  <TabsTrigger value="all">Semua</TabsTrigger>
                  <TabsTrigger value="errors">Error ({result.errors})</TabsTrigger>
                  <TabsTrigger value="warnings">Peringatan ({result.warnings})</TabsTrigger>
                  <TabsTrigger value="new">Baru ({count('new')})</TabsTrigger>
                  <TabsTrigger value="update">Diubah ({count('update')})</TabsTrigger>
                </TabsList>
              </Tabs>
              <Button disabled={!fresh || result.errors > 0 || !(count('new') + count('update')) || form.processing} onClick={() => send(true)}
                title={!fresh ? 'Berkas berubah: periksa lagi dulu' : undefined}>
                {form.processing && applying ? <Loader2 className="animate-spin" /> : <Check />} Terapkan {count('new') + count('update')} baris
              </Button>
            </div>
          </CardHeader>
          <div className="max-h-[65vh] overflow-y-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-muted"><TableRow>
                <TableHead className="pl-4">Baris</TableHead><TableHead>Barang</TableHead><TableHead>Jenis</TableHead>
                <TableHead className="text-right">Harga beli</TableHead><TableHead className="text-right">Harga jual</TableHead>
                <TableHead className="text-right">Stok sistem → fisik</TableHead><TableHead className="pr-4">Status</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {rows.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">Tidak ada baris.</TableCell></TableRow>}
                {rows.map(r => (
                  <TableRow key={r.line} className={cn(r.errors.length > 0 && 'bg-destructive/5')}>
                    <TableCell className="pl-4 align-top text-muted-foreground tabular-nums">{r.line}</TableCell>
                    <TableCell className="align-top whitespace-normal">
                      <div className="font-medium">[{r.code}] {r.name ?? '–'}</div>
                      <div className="text-xs text-muted-foreground">{r.unit}{r.min_stock > 0 && ` · min ${num(r.min_stock, 2)}`}</div>
                    </TableCell>
                    <TableCell className="align-top">{KINDS[r.kind]}</TableCell>
                    <TableCell className="text-right align-top tabular-nums">{rp(r.buy_price)}</TableCell>
                    <TableCell className="text-right align-top tabular-nums">{rp(r.sell_price)}</TableCell>
                    <TableCell className="text-right align-top tabular-nums">
                      {r.stock === null ? <span className="text-muted-foreground">tidak diubah</span> : <>
                        {r.onHand === null ? '–' : num(r.onHand, 2)} → <b>{num(r.stock, 2)}</b>
                        {r.diff !== 0 && <div className={cn('text-xs', r.diff < 0 ? 'text-destructive' : 'text-emerald-600')}>{r.diff > 0 ? '+' : ''}{num(r.diff, 2)}</div>}
                      </>}
                    </TableCell>
                    <TableCell className="pr-4 align-top whitespace-normal">
                      <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', ACTION[r.action][1])}>{ACTION[r.action][0]}</span>
                      {r.changes.length > 0 && <div className="mt-1 text-xs text-muted-foreground">{r.changes.join(', ')}</div>}
                      {r.errors.map(m => <div key={m} className="mt-1 flex gap-1 text-xs text-destructive"><XCircle className="mt-px size-3.5 shrink-0" /> {m}</div>)}
                      {r.warnings.map(m => <div key={m} className="mt-1 flex gap-1 text-xs text-amber-700 dark:text-amber-400"><AlertTriangle className="mt-px size-3.5 shrink-0" /> {m}</div>)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}
    </AppLayout>
  )
}
