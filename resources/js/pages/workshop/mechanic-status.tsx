// Not a page: Papan Mekanik's mechanic board (the Dasbor shows only a one-line count) (App\Services\Workshop\MechanicStatus) on the shared StatusBoard.
import { User, Wrench } from 'lucide-react'
import { StatusBoard, type StatusStyle } from '@/components/status-board'
import { num, rp } from '@/lib/format'

export type MechanicRow = {
  id: number; code: string; name: string; status: 'working' | 'idle'; detail: string; since: string | null; idleLong: boolean
  jobs: number; occupancy: number; share: number; workOrderId: number | null
}

const STATUS: Record<MechanicRow['status'], StatusStyle> = {
  working: { label: 'Kerja', dot: 'bg-sky-500', tile: 'border-sky-300 bg-sky-50 dark:border-sky-500/40 dark:bg-sky-500/10', icon: Wrench, hint: 'ditugaskan di work order yang belum keluar.' },
  idle: { label: 'Siap', dot: 'bg-emerald-500', tile: 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-500/10', icon: User, hint: 'bebas, bisa ditugaskan di Papan Mekanik.' },
}

export function MechanicStatusBoard({ mechanics }: { mechanics: MechanicRow[] }) {
  return (
    <StatusBoard title="Status mekanik sekarang" statuses={STATUS} idleLabel="Nganggur ≥3 hari" idleHint="siap, tapi tidak ditugaskan 3 hari atau lebih."
      tiles={mechanics.map(m => ({
        id: m.id, title: m.name, subtitle: m.code, status: m.status, detail: m.detail, since: m.since, idleLong: m.idleLong,
        href: m.workOrderId ? route('workshop.work-orders.show', m.workOrderId) : undefined,
        footer: <>
          <span>{num(m.jobs)} jasa periode ini</span>
          <span>okupansi {num(m.occupancy * 100)}%</span>
          <span>komisi {rp(m.share)}</span>
        </>,
      }))} />
  )
}
