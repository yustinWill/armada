import { router } from '@inertiajs/react'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { type TruckRow, TruckStatusBoard } from '../truck-status'
import { FleetGrid } from '../fleet-grid'
import { TruckProfit, type TruckProfitData } from '../truck-profit'

type Tab = 'status' | 'laba' | 'hari' | 'riwayat'

/**
 * Harian → Kinerja Truk (user, 2026-11-26: one page where Status Truk, Laba per Truk and the owner's Laba per Truk were three):
 * Status = every truck now; Laba = profit per truck for the scope picked, with each truck's costs, routes and trips; Hari = the truck × day grid of that scope;
 * Riwayat = every period since the data began (the picker is hidden). Laba and Riwayat only come with the reports ability.
 */
export default function KinerjaTruk({ scope, periods, trucks, tolerance, status, sortBy, profit }: {
  scope: ScopeValue; periods: PeriodChoice[]; trucks: TruckRow[]; tolerance: number; status: string | null; sortBy: string | null; profit: TruckProfitData | null
}) {
  const [tab, setTab] = useState<Tab>(() => {
    const t = new URLSearchParams(window.location.search).get('tampil')
    return profit && (t === 'laba' || t === 'hari' || t === 'riwayat') ? t : 'status'
  })
  const pick = (v: Tab) => {
    setTab(v)
    const url = new URL(window.location.href)
    v === 'status' ? url.searchParams.delete('tampil') : url.searchParams.set('tampil', v)
    window.history.replaceState(window.history.state, '', url)
  }

  return (
    <AppLayout title="Kinerja Truk" description="Status tiap truk sekarang, labanya di periode terpilih, dan labanya sejak data ada." active="Harian" pin={tab !== 'riwayat'}
      actions={<>
        {tab === 'laba' && scope.view === 'period' && scope.period && (
          <Button variant="outline" render={<a href={route('hauling.reports.csv', { report: 'laba-truk', period: scope.period })} />}><Download /> Excel (CSV)</Button>
        )}
        {tab !== 'riwayat' && (
          <PeriodPicker value={scope} periods={periods} onPick={q => router.get(location.pathname, { ...q, ...(tab !== 'status' && { tampil: tab }) }, { preserveScroll: true, preserveState: true })} />
        )}
      </>}>
      {profit && (
        <Tabs value={tab} onValueChange={v => pick(v as Tab)}>
          <TabsList><TabsTrigger value="status">Status sekarang</TabsTrigger><TabsTrigger value="laba">Laba periode</TabsTrigger><TabsTrigger value="hari">Hari per truk</TabsTrigger><TabsTrigger value="riwayat">Seumur hidup</TabsTrigger></TabsList>
        </Tabs>
      )}
      {tab === 'status' || !profit
        ? <TruckStatusBoard trucks={trucks} tolerance={tolerance} initial={status} sortBy={sortBy}
            scope={scope.view === 'period' ? 'periode ini' : scope.view === 'all' ? 'semua waktu' : 'rentang ini'} />
        : tab === 'hari'
          ? <Card>
              <CardHeader><CardTitle>Hari per truk</CardTitle><CardDescription>Tiap truk × tiap hari di periode terpilih; angka = rit, oranye = bengkel. Okupansi = hari dengan rit selesai ÷ semua hari. Klik truk untuk ceritanya.</CardDescription></CardHeader>
              <CardContent><FleetGrid rows={profit.fleet} query={scope.view === 'period' && scope.period ? { period: scope.period } : {}} /></CardContent>
            </Card>
          : <TruckProfit tab={tab} profit={profit} tolerance={tolerance} />}
    </AppLayout>
  )
}
