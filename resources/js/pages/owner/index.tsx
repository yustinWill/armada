import { Link } from '@inertiajs/react'
import { Section } from '@/components/dash-section'
import { Panel } from '@/components/panel'
import { Badge } from '@/components/ui/badge'
import { jt } from '@/lib/format'
import { OwnerLayout, OwnerPeriodPicker, useOwnerRoute } from './parts'
import { Aging, type AgingRow, type DayDetail, type FleetDay, FleetDays, CompanyChart, CompanyReceivables, DriverBoard, type DriverRow, OverdueList, RitTrend } from './visuals'

type Company = { code: string; name: string; sales: number; margin: number; marginNote: string; receivable: number; overdue: number; potong: number }

type Props = {
  scopeQuery: Record<string, Record<string, string | number>>
  perCompany: Company[]
  hauling: { trips: number; tonnes: number; trucks: number; partner: number }
  lossTrucks: { truck: string; partner: string | null; profit: number }[]
  overdue: { company: string; contact: string; ic: boolean; docs: number; late: number; open: number }[]
  drivers: { total: number; avgTrips: number; top: DriverRow[] }
  tonnesByDay: Record<string, number>
  costs: { label: string; amount: number; company: string }[]
  fleetDays: FleetDay[]
  dayDetail: Record<string, DayDetail>
  aging: AgingRow[]
  ages: Record<string, string>
}

export default function OwnerIndex({ perCompany, hauling, lossTrucks, overdue, scopeQuery, drivers, tonnesByDay, costs, fleetDays, dayDetail, aging, ages }: Props) {
  const to = useOwnerRoute()
  // the trucks are Hauling's page (user, 2026-11-26: one page per topic), opened on the same period
  const driversUrl = route('hauling.reports.show', { company: 'HL', report: 'sopir', ...scopeQuery.HL })

  return (
    <OwnerLayout title="Ringkasan" hideTitle active="Ikhtisar" withPeriod={false}>
      {/* two time bases, two sections (user, 2026-11-26): what the picker governs, and what is true today whatever it says */}
      <Section title="Periode" action={<OwnerPeriodPicker />}>
        <div className="grid gap-5 xl:grid-cols-5">
          <Panel className="xl:col-span-2" title="Pendapatan, biaya dan laba" href={to('owner.profit')}
            badge={lossTrucks.length > 0 && <Badge variant="destructive" render={<Link href={route('hauling.trucks.status', { company: 'HL', tampil: 'laba', ...scopeQuery.HL })} />}>{lossTrucks.length} truk rugi</Badge>}
            explain="Pendapatan periode ini dari perusahaan yang dipilih, lalu berapa persen jadi biaya dan berapa jadi laba. Laba Hauling = laba truk; Bengkel dan Kantin = penjualan − HPP.">
            <CompanyChart data={perCompany} partnerProfit={hauling.partner} costs={costs} href={code => to('owner.profit', { co: code })} />
          </Panel>
          <Panel className="xl:col-span-3" title="Truk jalan per hari" href={route('hauling.trucks.status', { company: 'HL', ...scopeQuery.HL })}
            explain="Semua truk × semua hari yang sudah lewat di periode ini. Berapa dari armada yang kerja tiap hari: angka besar di tanggal = berapa truk berbeda yang jalan (makin pekat makin banyak), angka kecil = jumlah rit hari itu; – = tidak ada yang jalan. Jalan = ada ritase selesai hari itu; bengkel = work order masih terbuka; sisanya nganggur."><FleetDays days={fleetDays} detail={dayDetail} /></Panel>
        </div>
        <div className="grid gap-5 xl:grid-cols-5">
          <Panel className="xl:col-span-3" title="Rit dan tonase per hari" href={route('hauling.trips.index', { company: 'HL', tab: 'done', ...scopeQuery.HL })}
            explain="Rit selesai dan tonase yang diangkut tiap hari di periode ini; tombol Rit / Ton mengganti batangnya, garisnya rata-rata 7 hari. Tanda di atas membandingkan 7 hari terakhir dengan 7 hari sebelumnya. Klik sebuah batang untuk melihat surat tugas hari itu.">
            <RitTrend days={fleetDays} tonnes={tonnesByDay} />
          </Panel>
          <Panel className="xl:col-span-2" title="Sopir terproduktif" href={driversUrl} detail={`Semua ${drivers.total} sopir`}
            explain="Lima sopir dengan rit selesai terbanyak di periode ini, lengkap dengan tonase, hari kerja dan pendapatan yang dibawanya. Klik satu sopir untuk melihat perhitungannya.">
            <DriverBoard rows={drivers.top} total={drivers.total} avg={drivers.avgTrips} query={scopeQuery.HL} />
          </Panel>
        </div>
      </Section>

      <Section title="Saat ini" live note="Tidak tergantung periode.">
        <div className="grid gap-5 xl:grid-cols-5">
          <Panel className="xl:col-span-3" title="Umur piutang" href={to('owner.receivables')}
            explain="Yang belum dibayar pelanggan hari ini: berapa yang sudah lewat jatuh tempo dan berapa lama, dan pelanggan yang paling besar tunggakannya.">
            <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
              <Aging rows={aging} ages={ages} />
              <OverdueList bare items={overdue} href={contact => to('owner.receivables', { cari: contact })} />
            </div>
          </Panel>
          <Panel className="xl:col-span-2" title="Per perusahaan" href={to('owner.receivables')}
            explain="Piutang terbuka tiap perusahaan hari ini: berapa yang sudah lewat jatuh tempo (merah), berapa yang belum, dan potongan yang belum terpotong. Satu perusahaan membuka halaman piutangnya.">
            <CompanyReceivables rows={perCompany} href={code => (code === 'HL' ? route('hauling.invoices.index', { company: 'HL', status: 'open' }) : code === 'WS' ? route('workshop.receivables.index', { company: 'WS' }) : route('kantin.debts.index', { company: 'KT' }))} />
          </Panel>
        </div>
      </Section>
    </OwnerLayout>
  )
}
