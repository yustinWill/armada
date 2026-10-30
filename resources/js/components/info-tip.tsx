import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/** An ⓘ next to a title whose explanation would crowd the card; the text shows on hover or focus. */
export function InfoTip({ children, label = 'Penjelasan' }: { children: ReactNode; label?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<button type="button" aria-label={label} className="inline-flex text-muted-foreground hover:text-foreground" />}>
        <Info className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent className="max-w-72 text-pretty">{children}</TooltipContent>
    </Tooltip>
  )
}
