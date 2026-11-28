import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

// A figure with its unit: "Rp 134 jt", "1.228 ton", "22 hari", "+34%", "12,3 t". Only one group, so split() keeps every match at an odd index.
const FIGURE = /(Rp\s[\d.,]+(?:\s?jt)?|[+\-−]?\d[\d.,]*\s?(?:jt|ton|rit|hari|truk|sopir|km|kg|L|t|%)(?![\p{L}]))/gu
const DOC = /^[A-Z]{2,3}-\d{4}-\d+$/

const strong = 'font-medium text-foreground'

function Fact({ text }: { text: string }) {
  const truck = text.match(/^Truk (.+)$/), driver = text.match(/^sopir (.+)$/)
  if (truck) return <span className="rounded-md bg-muted px-1.5 py-px text-[0.85em] font-semibold text-foreground">{truck[1]}</span>
  if (DOC.test(text)) return <span className={cn(strong, 'tabular-nums')}>{text}</span>
  if (driver) return <span>sopir <b className={strong}>{driver[1]}</b></span>
  // a route (no "label: old → new" edit) gets its own line, origin and destination apart
  if (!text.includes(':') && text.includes(' → ')) {
    const [from, to] = text.split(' → ')
    return <span className="flex basis-full items-center gap-1.5 text-foreground/80">{from}<ArrowRight className="size-3 shrink-0 text-muted-foreground" />{to}</span>
  }
  return <span>{text.split(FIGURE).map((s, i) => i % 2 ? <b key={i} className={cn(strong, 'tabular-nums')}>{s}</b> : s)}</span>
}

/**
 * A line of facts joined by " · " that can be scanned (user, 2026-11-28: too much text without a visual difference): a truck is a chip,
 * a document number and a figure with its unit are strong, a driver is named, a route sits on its own line; the rest stays muted.
 * Pass the same string the row used to print.
 */
export function Facts({ text, className }: { text: string; className?: string }) {
  return <span className={cn('flex flex-wrap items-center gap-x-2 gap-y-0.5', className)}>{text.split(' · ').map((p, i) => <Fact key={i} text={p} />)}</span>
}
