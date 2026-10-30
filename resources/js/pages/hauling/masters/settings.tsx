import { useForm } from '@inertiajs/react'
import { Loader2 } from 'lucide-react'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'

type Settings = { advance_pct: number; fuel_tolerance_pct: number; fuel_price_port: number; fuel_price_wsta: number }

export default function HaulingSettings({ settings }: { settings: Settings }) {
  const can = useCan()
  const form = useForm({
    advance_pct: String(settings.advance_pct), fuel_tolerance_pct: String(settings.fuel_tolerance_pct),
    fuel_price_port: String(settings.fuel_price_port), fuel_price_wsta: String(settings.fuel_price_wsta),
  })
  const input = (k: keyof Settings, label: string, hint: string, suffix: string) => (
    <Field label={label} error={form.errors[k]} hint={hint}>
      <div className="relative">
        <Input type="number" step="any" value={form.data[k]} onChange={e => form.setData(k, e.target.value)} className="pr-12" />
        <span className="pointer-events-none absolute top-2 right-3 text-sm text-muted-foreground">{suffix}</span>
      </div>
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
            {input('fuel_tolerance_pct', 'Toleransi solar', 'Klaim di atas standar lebih dari ini ditandai.', '%')}
            {input('fuel_price_port', 'Harga solar pelabuhan', 'Rupiah per liter.', 'Rp/L')}
            {input('fuel_price_wsta', 'Harga solar tangki WSTA', 'Rupiah per liter.', 'Rp/L')}
          </form>
        </CardContent>
        <CardFooter>{can('masters') ? <Button type="submit" form="settings-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button> : <p className="text-sm text-muted-foreground">Hanya kepala yang bisa mengubah pengaturan.</p>}</CardFooter>
      </Card>
    </AppLayout>
  )
}
