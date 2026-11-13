import { Link } from '@inertiajs/react'

/** A truck code that opens the truck (user, 2026-11-13: the key names in a list are links). */
export function TruckLink({ id, code }: { id: number; code: string }) {
  return <Link href={route('hauling.trucks.show', id)} className="font-semibold whitespace-nowrap hover:underline">{code}</Link>
}

/** A driver's name that opens their page (trips, days, claims, slips; user, 2026-11-13). */
export function DriverLink({ id, name }: { id: number | null; name: string | null }) {
  if (!id || !name) return <>{name ?? '–'}</>
  return <Link href={route('hauling.drivers.show', id)} className="whitespace-nowrap hover:underline">{name}</Link>
}
