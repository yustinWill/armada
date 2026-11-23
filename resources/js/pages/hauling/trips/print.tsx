import { Head } from '@inertiajs/react'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { num, rp } from '@/lib/format'
import { printAs } from '@/lib/print'

type Props = {
  trip: {
    number: string; date: string; company: string; driver: string; truck: string; plate: string | null; route: string; km: number
    customer: string; doNumber: string | null; standardLiters: number; wage: number; advance: number; pitKg: number | null; destinationKg: number | null
  }
}

/** The printable Surat Tugas (A5 landscape); the button bar is hidden on paper. */
export default function Print({ trip: t }: Props) {
  const rows: [string, React.ReactNode][] = [
    ['Sopir', <b>{t.driver}</b>],
    ['Truk', `${t.truck}${t.plate ? ` · ${t.plate}` : ''}`],
    ['Rute', `${t.route} (${num(t.km)} km)`],
    ['Pelanggan', t.customer],
    ['No. DO', t.doNumber || '–'],
    ['Standar solar', `${num(t.standardLiters)} liter`],
    ['Uang jalan diterima', <><b>{rp(t.advance)}</b> <span className="text-zinc-500">(dipotong dari upah {rp(t.wage)})</span></>],
    ['Netto timbangan tambang', t.pitKg ? `${num(t.pitKg)} kg` : '………………………… kg'],
    ['Netto timbangan tujuan', t.destinationKg ? `${num(t.destinationKg)} kg` : '………………………… kg'],
  ]

  return (
    <div className="min-h-svh bg-muted/40 p-6 print:bg-white print:p-0">
      <Head title={`Surat Tugas ${t.number}`} />
      <style>{'@page { size: A5 landscape; margin: 10mm; }'}</style>
      <div className="mx-auto mb-4 flex max-w-3xl justify-end gap-2 print:hidden">
        <Button onClick={() => printAs('Surat Tugas', t.number, t.driver)}><Printer /> Cetak</Button>
      </div>
      <div className="mx-auto max-w-3xl rounded-xl border bg-white p-8 text-sm text-zinc-900 shadow-sm print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xl font-bold tracking-tight">SURAT TUGAS ANGKUTAN</div>
            <div className="text-zinc-500">{t.company}</div>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold">{t.number}</div>
            <div>{t.date}</div>
          </div>
        </div>
        <table className="mt-5 w-full">
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label} className="border-b border-zinc-100">
                <td className="w-2/5 py-2 text-zinc-500">{label}</td>
                <td className="py-2">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-14 grid grid-cols-3 gap-6 text-center">
          {['Admin', 'Sopir', 'Petugas timbangan'].map(s => <div key={s} className="border-t border-zinc-400 pt-1.5">{s}</div>)}
        </div>
      </div>
    </div>
  )
}
