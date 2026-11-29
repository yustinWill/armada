import { Link, usePage } from '@inertiajs/react'
import { Section } from '@/components/dash-section'
import { Panel } from '@/components/panel'
import { Badge } from '@/components/ui/badge'
import { jt } from '@/lib/format'
import { OwnerLayout, OwnerPeriodPicker, type OwnerProps, useOwnerRoute } from './parts'
import { type AgingRow, type CustomerIncome, type DayDetail, type FleetDay, FleetDays, CompanyChart, CostBreakdown, Receivables, RitTrend, TopCustomers, RitSmoothed, type Versus, VersusPrevious } from './visuals'

type Company = { code: string; name: string; sales: number; margin: number; marginNote: string; receivable: number; overdue: number; potong: number }

type Props = {
  scopeQuery: Record<string, Record<string, string | number>>
  perCompany: Company[]
  hauling: { trips: number; tonnes: number; trucks: number; partner: number }
  lossTrucks: { truck: string; partner: string | null; profit: number }[]
  overdue: { company: string; contact: string; ic: boolean; docs: number; late: number; open: number }[]
  tonnesByDay: Record<string, number>
  costs: { label: string; amount: number; company: string }[]
  fleetDays: FleetDay[]
  customers: CustomerIncome[]
  dayDetail: Record<string, DayDetail>
  aging: AgingRow[]
  ages: Record<string, string>
  versus: Versus | null
}

export default function OwnerIndex({ perCompany, hauling, lossTrucks, overdue, scopeQuery, tonnesByDay, costs, fleetDays, customers, dayDetail, aging, ages, versus }: Props) {
  const to = useOwnerRoute()
  const { scope, choices, period } = usePage<OwnerProps>().props
  const now = scope.view === 'range' ? scope.label : choices.find(c => c.id === period)?.name ?? scope.label // what the comparison card calls this period
  // the trucks are Hauling's page (user, 2026-11-26: one page per topic), opened on the same period

  return (
    <OwnerLayout title="Ringkasan" hideTitle active="Ikhtisar" withPeriod={false}>
      <Section title="Saat ini" live note="Tidak tergantung periode.">
        <Panel title="Piutang" href={to('owner.receivables')}
          explain="Yang belum dibayar pelanggan hari ini. Centang perusahaan mana yang dihitung: totalnya, umurnya (berapa yang sudah lewat jatuh tempo dan berapa lama) dan pelanggan yang paling besar tunggakannya mengikuti. Nama perusahaan membuka halaman piutangnya, satu pelanggan membuka daftar piutangnya.">
          <Receivables companies={perCompany} aging={aging} ages={ages} overdue={overdue}
            companyHref={code => (code === 'HL' ? route('hauling.invoices.index', { company: 'HL', status: 'open' }) : code === 'WS' ? route('workshop.receivables.index', { company: 'WS' }) : route('kantin.debts.index', { company: 'KT' }))}
            contactHref={contact => to('owner.receivables', { cari: contact })} />
        </Panel>
      </Section>

      {/* two time bases, two sections (user, 2026-11-26): what the picker governs, and what is true today whatever it says */}
      <Section title="Periode" action={<OwnerPeriodPicker />}>
        <div className="grid gap-5 xl:grid-cols-5">
          <Panel className="xl:col-span-2" title="Pendapatan, biaya dan laba" href={to('owner.profit')}
            badge={lossTrucks.length > 0 && <Badge variant="destructive" render={<Link href={route('hauling.trucks.status', { company: 'HL', tampil: 'laba', ...scopeQuery.HL })} />}>{lossTrucks.length} truk rugi</Badge>}
            explain="Pendapatan periode ini dari perusahaan yang dipilih, lalu berapa persen jadi biaya dan berapa jadi laba. Laba Hauling = laba truk; Bengkel dan Kantin = penjualan − HPP.">
            <CompanyChart data={perCompany} partnerProfit={hauling.partner} costs={costs} href={code => to('owner.profit', { co: code })} />
          </Panel>
          <Panel className="xl:col-span-3" title="Truk jalan per hari" href={route('hauling.trucks.status', { company: 'HL', ...scopeQuery.HL })}
            explain="Semua truk × semua hari yang sudah lewat di periode ini. Berapa dari armada yang kerja tiap hari: angka di tanggal = berapa truk berbeda yang jalan (makin pekat makin banyak), titik oranye = ada truk di bengkel hari itu; – = tidak ada yang jalan. Arahkan ke tanggal untuk rit dan rinciannya. Jalan = ada ritase selesai hari itu; bengkel = work order masih terbuka; sisanya nganggur."><FleetDays days={fleetDays} detail={dayDetail} /></Panel>
        </div>
        <div className="grid gap-5 xl:grid-cols-5">
          <Panel className="xl:col-span-3" title="Rit dan tonase per hari" href={route('hauling.trips.index', { company: 'HL', tab: 'done', ...scopeQuery.HL })}
            explain="Rit selesai dan tonase yang diangkut tiap hari di periode ini; batangnya rit (sumbu kiri), garisnya tonase (sumbu kanan). Tanda di atas membandingkan 7 hari terakhir dengan 7 hari sebelumnya. Klik sebuah batang untuk melihat surat tugas hari itu.">
            <RitTrend days={fleetDays} tonnes={tonnesByDay} />
          </Panel>
          <Panel className="xl:col-span-2" title="Tren rit" href={route('hauling.trips.index', { company: 'HL', tab: 'done', ...scopeQuery.HL })}
            explain="Arah rit di periode ini: rit per hari dihaluskan rata-rata 3 hari (garis tebal) terhadap rata-rata periode (garis putus-putus), dan rit tiap truk yang jalan (garis putus-putus biru: naik berarti truknya lebih giat, bukan sekadar lebih banyak truk), lalu rata-rata rit tiap hari dalam seminggu. Hari tersibuk ada di grafik sebelahnya.">
            <RitSmoothed days={fleetDays} />
          </Panel>
        </div>
        <div className="grid gap-5 xl:grid-cols-5">
          <Panel className="xl:col-span-3" title="Pelanggan terbesar" href={route('hauling.customers.index', { company: 'HL' })}
            explain="Dari pelanggan mana pendapatan Hauling periode ini datang, terbesar dulu: persen dari yang terbesar dan tiga terbesar menunjukkan seberapa bergantung pada sedikit pelanggan, tiap pelanggan dengan rute utamanya, jumlah truk, rit, tonase, tarif per ton, dan sisa piutangnya (merah = yang sudah telat). Pendapatan sama dengan pendapatan truk di grafik atas. Klik nama membuka halaman pelanggannya.">
            <TopCustomers rows={customers} href={id => route('hauling.customers.show', { company: 'HL', contact: id })} />
          </Panel>
          <Panel className="xl:col-span-2" title="Ke mana biaya pergi" href={to('owner.profit')}
            explain="Biaya di grafik pertama dibuka satu per satu: biaya Hauling per jenis (solar, gaji sopir, bengkel, …), HPP Bengkel dan Kantin, dan leasing, terbesar dulu dengan porsinya dari seluruh biaya. Klik satu baris untuk melihat Laba Rugi perusahaannya. Gaji, Biaya Operasional dan bagian mitra ada di Laba Rugi.">
            <CostBreakdown costs={costs} href={code => to('owner.profit', { co: code })} />
          </Panel>
        </div>
        {versus && (
          <Panel title="Dibanding periode lain" href={to('owner.profit')}
            explain="Periode ini dibanding satu atau beberapa periode (atau bulan) sebelumnya yang dipilih, secara bawaan yang tepat sebelumnya, sampai empat sekaligus. Grafik: total pendapatan, biaya dan laba, satu batang per periode. Tabel: tiap perusahaan dan totalnya dengan perubahannya terhadap setiap pembanding, bertanda warna periode itu. Biaya = pendapatan − laba seperti di grafik pertama; biaya naik berwarna merah, laba diubah dalam rupiah karena persen di dekat nol tidak berarti. Periode yang masih berjalan dibanding periode yang sudah penuh.">
            <VersusPrevious companies={perCompany} versus={versus} now={now} />
          </Panel>
        )}
      </Section>
    </OwnerLayout>
  )
}
