import { Link } from '@inertiajs/react'

/** A truck code that opens the truck (user, 2026-11-13: the key names in a list are links). */
export function TruckLink({ id, code }: { id: number; code: string }) {
  return <Link href={route('hauling.trucks.show', id)} className="font-semibold whitespace-nowrap hover:underline">{code}</Link>
}

/** A driver's name that narrows this list to them, every status, same date range (there is no driver page). */
export function DriverFilter({ name }: { name: string | null }) {
  if (!name) return <>–</>
  const url = new URL(window.location.href)
  url.searchParams.set('tab', 'all')
  url.searchParams.set('q', name)
  url.searchParams.delete('page')
  return <Link href={url.pathname + url.search} preserveScroll title={`Semua milik ${name} di daftar ini`} className="hover:underline">{name}</Link>
}
