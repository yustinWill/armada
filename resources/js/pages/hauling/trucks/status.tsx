import { router } from '@inertiajs/react'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import AppLayout from '@/layouts/app-layout'
import { type TruckRow, TruckStatusBoard } from '../truck-status'

/** Harian → Status Truk: every truck now, one row each; rit, laba and solar follow the scope picked. */
export default function TruckStatusPage({ scope, periods, trucks, tolerance, status, sortBy }: {
  scope: ScopeValue; periods: PeriodChoice[]; trucks: TruckRow[]; tolerance: number; status: string | null; sortBy: string | null
}) {
  return (
    <AppLayout title="Status Truk" description="Apa yang dikerjakan tiap truk sekarang. Klik truk untuk lognya." active="Harian"
      actions={<PeriodPicker value={scope} periods={periods} onPick={q => router.get(location.pathname, q, { preserveScroll: true, preserveState: true })} />}>
      <TruckStatusBoard trucks={trucks} tolerance={tolerance} initial={status} sortBy={sortBy}
        scope={scope.view === 'period' ? 'periode ini' : scope.view === 'all' ? 'semua waktu' : 'rentang ini'} />
    </AppLayout>
  )
}
