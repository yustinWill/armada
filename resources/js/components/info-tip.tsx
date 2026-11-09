import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

/**
 * An ⓘ next to a title whose explanation would crowd the card. Opens on hover and on click/tap (user, 2026-11-03:
 * a hover-only tooltip did nothing when clicked, and nothing at all on a phone).
 */
export function InfoTip({ children, label = 'Penjelasan' }: { children: ReactNode; label?: string }) {
  return (
    <Popover>
      <PopoverTrigger openOnHover delay={150} render={<button type="button" aria-label={label} className="relative inline-flex text-muted-foreground hover:text-foreground after:absolute after:-inset-2.5 after:content-['']" /* a 34 px tap area around the 14 px icon */ />}>
        <Info className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent className="w-auto max-w-80 text-xs font-normal text-pretty">{children}</PopoverContent>
    </Popover>
  )
}
