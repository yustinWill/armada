import { cn } from '@/lib/utils'

/** The status badge of the lists (trips, fuel claims, …): [label, colour classes] from the page's status map. */
export function StatusPill({ style }: { style: readonly [string, string] }) {
  return <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', style[1])}>{style[0]}</span>
}
