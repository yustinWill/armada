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

/** A Surat Tugas number that opens the trip. */
export function TripLink({ id, number }: { id: number; number: string }) {
  return <Link href={route('hauling.trips.show', id)} className="font-mono text-xs whitespace-nowrap hover:underline">{number}</Link>
}

/** A route code that opens the route (km, standard litres, wages). */
export function RouteLink({ id, code }: { id: number; code: string }) {
  return <Link href={route('hauling.routes.show', id)} className="whitespace-nowrap hover:underline">{code}</Link>
}

/** A customer's name that opens their page (trips, tarif, tagihan). */
export function CustomerLink({ id, name }: { id: number; name: string }) {
  return <Link href={route('hauling.customers.show', id)} className="whitespace-nowrap hover:underline">{name}</Link>
}
