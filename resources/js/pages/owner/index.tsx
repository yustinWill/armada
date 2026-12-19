import { Link } from '@inertiajs/react'
import { Section } from '@/components/dash-section'
import { Panel } from '@/components/panel'
import { Badge } from '@/components/ui/badge'
import { jt } from '@/lib/format'
import { OwnerLayout, OwnerPeriodPicker, useCompanyList, useOwnerRoute } from './parts'
import { type AgingRow, type CustomerIncome, type DayDetail, type FleetDay, FleetDays, CompanyChart, CostBreakdown, Receivables, RitTrend, TopCustomers, RitSmoothed, type RitPeak, type TopRoute, type Versus, VersusPrevious } from './visuals'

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
  ritPeak: RitPeak | null
  topRoutes: TopRoute[]
}

export default function OwnerIndex({ perCompany, hauling, lossTrucks, overdue, scopeQuery, tonnesByDay, costs, fleetDays, customers, dayDetail, aging, ages, versus, ritPeak, topRoutes }: Props) {
  const to = useOwnerRoute()
  const { list, kindOf } = useCompanyList()
  // the trucks are Hauling's page (user, 2026-11-26: one page per topic), opened on the same period; with a second Hauling company the
  // panels add both up, so their Detail opens Laba Rugi instead of one company's page
  const haulers = list.filter(c => c.kind === 'HL')
  const hl = haulers.length === 1 ? haulers[0].code : null
  const inHauling = (name: string, params: Record<string, string | number> = {}) => (hl ? route(name, { company: hl, ...params, ...scopeQuery[hl] }) : to('owner.profit'))

  return (
    <OwnerLayout title="Ringkasan" hideTitle active="Ikhtisar" withPeriod={false}>
      <Section title="Saat ini" live note="Tidak tergantung periode.">
        <Panel title="Piutang" href={to('owner.receivables')}
          explain="Yang belum dibayar pelanggan hari ini. Centang perusahaan mana yang dihitung: totalnya, umurnya (berapa yang sudah lewat jatuh tempo dan berapa lama) dan pelanggan yang paling besar tunggakannya mengikuti. Nama perusahaan membuka halaman piutangnya, satu pelanggan membuka daftar piutangnya.">
          <Receivables companies={perCompany} aging={aging} ages={ages} overdue={overdue}
            companyHref={code => (kindOf(code) === 'HL' ? route('hauling.invoices.index', { company: code, status: 'open' }) : kindOf(code) === 'WS' ? route('workshop.receivables.index', { company: code }) : route('kantin.debts.index', { company: code }))}
            contactHref={contact => to('owner.receivables', { cari: contact })} />
        </Panel>
      </Section>

      {/* two time bases, two sections (user, 2026-11-26): what the picker governs, and what is true today whatever it says */}
      <Section title="Periode" action={<OwnerPeriodPicker />}>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
          <Panel className="xl:col-span-2" title="Pendapatan, biaya dan laba" href={to('owner.profit')}
            badge={lossTrucks.length > 0 && <Badge variant="destructive" render={<Link href={inHauling('hauling.trucks.status', { tampil: 'laba' })} />}>{lossTrucks.length} truk rugi</Badge>}
            explain="Pendapatan periode ini dari perusahaan yang dipilih, lalu berapa persen jadi biaya dan berapa jadi laba. Laba Hauling = laba truk; Bengkel dan Kantin = penjualan − HPP.">
            <CompanyChart data={perCompany} partnerProfit={hauling.partner} costs={costs} href={code => to('owner.profit', { co: code })} />
          </Panel>
          <Panel className="xl:col-span-3" title="Truk jalan per hari" href={inHauling('hauling.trucks.status')}
            explain="Semua truk × semua hari yang sudah lewat di periode ini. Berapa dari armada yang kerja tiap hari: angka di tanggal = berapa truk berbeda yang jalan (makin pekat makin banyak), titik oranye = ada truk di bengkel hari itu; – = tidak ada yang jalan. Arahkan ke tanggal untuk rit dan rinciannya. Jalan = ada ritase selesai hari itu; bengkel = work order masih terbuka; sisanya nganggur."><FleetDays days={fleetDays} detail={dayDetail} /></Panel>
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
          <Panel className="xl:col-span-3" title="Rit dan tonase per hari" href={inHauling('hauling.trips.index', { tab: 'done' })}
            explain="Rit selesai dan tonase yang diangkut tiap hari di periode ini; batangnya rit (sumbu kiri), garisnya tonase (sumbu kanan). Klik sebuah batang untuk melihat surat tugas hari itu.">
            <RitTrend days={fleetDays} tonnes={tonnesByDay} />
          </Panel>
          <Panel className="xl:col-span-2" title="Tren rit" href={inHauling('hauling.trips.index', { tab: 'done' })}
            explain="Angka besar: hari dengan rit terbanyak di periode ini dan pelanggan yang paling banyak dilayani hari itu. Grafik: arah rit di periode ini: rit per hari dihaluskan rata-rata 3 hari (garis tebal) terhadap rata-rata periode (garis putus-putus), dan rit tiap truk yang jalan (garis putus-putus biru: naik berarti truknya lebih giat, bukan sekadar lebih banyak truk). Di bawahnya rute dengan rit selesai terbanyak di periode ini: jumlah rit dan porsinya dari semua rit, pelanggan utamanya, berapa truk yang menjalaninya dan tonasenya. Klik nama rute untuk membuka halamannya.">
            <RitSmoothed days={fleetDays} peak={ritPeak} routes={topRoutes} routeHref={(id, company) => route('hauling.routes.show', { company, route: id })} />
          </Panel>
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
          <Panel className="xl:col-span-3" title="Pelanggan terbesar" href={hl ? route('hauling.customers.index', { company: hl }) : to('owner.profit')}
            explain="Dari pelanggan mana pendapatan Hauling periode ini datang: lingkaran = porsi tiap pelanggan, totalnya di tengah; daftar di sampingnya, terbesar dulu, dengan pendapatan, persen dan jumlah rit. Lebih dari empat pelanggan, sisanya digabung jadi Lainnya. Totalnya sama dengan pendapatan truk di grafik atas. Klik nama untuk membuka halaman pelanggannya (rute, truk dan piutangnya ada di sana).">

            <TopCustomers rows={customers} href={(id, company) => route('hauling.customers.show', { company, contact: id })} />
          </Panel>
          <Panel className="xl:col-span-2" title="Ke mana biaya pergi" href={to('owner.profit')}
            explain="Biaya di grafik pertama dibuka satu per satu: biaya Hauling per jenis (solar, gaji sopir, bengkel, …), HPP Bengkel dan Kantin, dan leasing, terbesar dulu dengan porsinya dari seluruh biaya. Klik satu baris untuk melihat Laba Rugi perusahaannya. Gaji, Biaya Operasional dan bagian mitra ada di Laba Rugi.">
            <CostBreakdown costs={costs} href={code => to('owner.profit', { co: code })} />
          </Panel>
        </div>
        {versus && (
          <Panel title="Dibanding periode lain" href={to('owner.profit')}
            explain="Satu periode (atau bulan) dibanding satu atau beberapa lainnya, sampai empat sekaligus. Yang dilihat secara bawaan periode yang dipilih di atas, dan pembandingnya periode tepat sebelumnya; keduanya bisa diganti. Grafik: total pendapatan, biaya dan laba, satu batang per periode. Tabel: tiap perusahaan dan totalnya dengan perubahannya terhadap setiap pembanding, bertanda warna periode itu. Biaya = pendapatan − laba seperti di grafik pertama; biaya naik berwarna merah, laba diubah dalam rupiah karena persen di dekat nol tidak berarti. Periode yang masih berjalan dibanding periode yang sudah penuh.">
            <VersusPrevious companies={perCompany} versus={versus} />
          </Panel>
        )}
      </Section>
    </OwnerLayout>
  )
}
