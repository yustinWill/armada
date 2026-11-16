import { Link } from '@inertiajs/react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import AppLayout from '@/layouts/app-layout'
import { cn } from '@/lib/utils'
import { type Activity, ActivityFeed, KIND } from './activity-feed'

type Props = { items: Activity[]; more: boolean; kind: string | null; before: string | null }

/** Aktivitas: the Dasbor's feed in full, 30 at a time, newest first; a chip keeps one kind (user, 2026-11-16). */
export default function ActivityPage({ items, more, kind, before }: Props) {
  const page = (q: { jenis?: string | null; sebelum?: string }) => route('hauling.activity', Object.fromEntries(Object.entries(q).filter(([, v]) => v)))
  const chip = (key: string | null, label: string) => (
    <Link key={key ?? 'all'} href={page({ jenis: key })} preserveScroll
      className={cn('rounded-full border px-3 py-1 text-sm transition-colors', kind === key ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted')}>{label}</Link>
  )

  return (
    <AppLayout title="Aktivitas" description="Semua yang dicatat dan diubah di Hauling, terbaru di atas: siapa, kapan, dan nilai lama → baru untuk setiap perubahan.">
      <div className="flex flex-wrap gap-2">
        {chip(null, 'Semua')}
        {Object.entries(KIND).map(([key, [label]]) => chip(key, label))}
      </div>
      <ActivityFeed items={items} />
      <div className="flex justify-between">
        {before ? <Button variant="outline" render={<Link href={page({ jenis: kind })} />}><ArrowLeft /> Terbaru</Button> : <span />}
        {more && <Button variant="outline" render={<Link href={page({ jenis: kind, sebelum: items[items.length - 1].at })} />}>Lebih lama <ArrowRight /></Button>}
      </div>
    </AppLayout>
  )
}
