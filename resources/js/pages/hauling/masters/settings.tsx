import { useForm } from '@/lib/use-form'
import { Loader2 } from 'lucide-react'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { stamp } from '@/lib/format'

type Settings = { advance_pct: number; fuel_tolerance_pct: number; fuel_tolerance_liters: number; fuel_price_port: number; fuel_price_wsta: number }
type Change = { id: number; at: string; by: string | null; changes: string[] }

/** A number input with its unit inside; Field's id goes to the input, so the label names and focuses it. */
function Suffixed({ suffix, value, onChange, ...aria }: { suffix: string; value: string; onChange: (v: string) => void; id?: string; 'aria-describedby'?: string }) {
  return (
    <div className="relative">
      <Input type="number" step="any" value={value} onChange={e => onChange(e.target.value)} className="pr-16" {...aria} />
      <span className="pointer-events-none absolute top-2 right-3 text-sm text-muted-foreground">{suffix}</span>
    </div>
  )
}

export default function HaulingSettings({ settings, history }: { settings: Settings; history: Change[] }) {
  const can = useCan()
  const form = useForm({
    advance_pct: String(settings.advance_pct), fuel_tolerance_pct: String(settings.fuel_tolerance_pct), fuel_tolerance_liters: String(settings.fuel_tolerance_liters),
    fuel_price_port: String(settings.fuel_price_port), fuel_price_wsta: String(settings.fuel_price_wsta),
  })
  const input = (k: keyof Settings, label: string, hint: string, suffix: string) => (
    <Field label={label} error={form.errors[k]} hint={hint}>
      <Suffixed suffix={suffix} value={form.data[k]} onChange={v => form.setData(k, v)} />
    </Field>
  )
  return (
    <AppLayout title="Pengaturan Hauling" active="Pengaturan">
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Sopir & solar</CardTitle>
          <CardDescription>Berlaku untuk surat tugas dan klaim yang dibuat sesudah perubahan; yang lama tetap.</CardDescription>
        </CardHeader>
        <CardContent>
          <form id="settings-form" onSubmit={e => (e.preventDefault(), form.put(route('hauling.settings.update')))} className="grid gap-4 sm:grid-cols-2">
            {input('advance_pct', 'Uang jalan', 'Persen dari upah, dibayar saat berangkat dan dipotong di slip.', '%')}
            <div className="hidden sm:block" />
            {input('fuel_tolerance_pct', 'Toleransi solar', 'Persen dari standar liter rute.', '%')}
            {input('fuel_tolerance_liters', 'Atau liter per ritase', 'Klaim ditandai lewat batas hanya di atas yang lebih besar dari keduanya. 0 = hanya persen.', 'L/ritase')}
            {input('fuel_price_port', 'Harga solar pelabuhan', 'Rupiah per liter.', 'Rp/L')}
            {input('fuel_price_wsta', 'Harga solar tangki WSTA', 'Rupiah per liter.', 'Rp/L')}
          </form>
        </CardContent>
        <CardFooter>{can('masters') ? <Button type="submit" form="settings-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button> : <p className="text-sm text-muted-foreground">Hanya kepala yang bisa mengubah pengaturan.</p>}</CardFooter>
      </Card>

      {/* who changed what (Riwayat Perubahan of this setting; user, 2026-11-13) */}
      <Card className="max-w-2xl gap-0 py-0">
        <CardHeader className="border-b py-4"><CardTitle>Riwayat perubahan</CardTitle><CardDescription>Siapa mengubah pengaturan ini, kapan, dari berapa ke berapa.</CardDescription></CardHeader>
        {history.length === 0 ? <p className="px-4 py-6 text-center text-sm text-muted-foreground">Belum pernah diubah.</p> : (
          <ul className="divide-y text-sm">
            {history.map(h => (
              <li key={h.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4">
                <div className="text-muted-foreground"><div>{stamp(h.at)}</div><div className="text-xs">{h.by ?? '–'}</div></div>
                <ul className="grid gap-0.5">{h.changes.map(c => <li key={c}>{c}</li>)}</ul>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppLayout>
  )
}
