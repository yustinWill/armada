import * as React from "react"
import { cn } from "cn"

/**
 * A table wider than its card scrolls sideways; while columns are still hidden on the right, that edge fades out
 * (user, 2026-12-19: on a phone it wasn't clear there was more). Gone at the end of the scroll, and on a table that fits.
 */
function Table({ className, ...props }: React.ComponentProps<"table">) {
  const box = React.useRef<HTMLDivElement>(null)
  const [more, setMore] = React.useState(false)
  React.useEffect(() => {
    const el = box.current
    if (!el) return
    const check = () => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
    check()
    const seen = new ResizeObserver(check)
    seen.observe(el)
    if (el.firstElementChild) seen.observe(el.firstElementChild)
    el.addEventListener("scroll", check, { passive: true })
    return () => { seen.disconnect(); el.removeEventListener("scroll", check) }
  }, [])
  return (
    <div className="relative w-full">
      <div ref={box} data-slot="table-container" className="relative w-full overflow-x-auto">
        <table
          data-slot="table"
          className={cn("w-full caption-bottom text-sm", className)}
          {...props}
        />
      </div>
      {more && <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-card to-transparent" />}
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-2 text-left align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}

/** A line of fields on a phone: the row becomes a 2-column grid, each cell labelled from its `data-label` (the header is hidden). Pair with `max-md:block` on Table and TableBody. */
export const PHONE_ROW = 'align-top max-md:grid max-md:grid-cols-2 max-md:gap-x-3 max-md:gap-y-2 max-md:p-3 max-md:[&>td]:p-0 max-md:[&>td]:text-left max-md:[&>td]:whitespace-normal max-md:[&>td]:before:block max-md:[&>td]:before:text-xs max-md:[&>td]:before:text-muted-foreground max-md:[&>td]:before:content-[attr(data-label)]'
