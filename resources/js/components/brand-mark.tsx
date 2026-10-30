/**
 * armada's mark (user, 2026-10-30, "Formasi"): three chevrons in formation moving forward, the three businesses
 * (hauling, bengkel, kantin) advancing together; the tip forms an A. Drawn in currentColor; public/favicon.svg is the same.
 */
export function BrandMark({ className }: { className?: string }) {
  const chevron = (y: number, opacity: number) => (
    <path d={`M8 ${y + 8} L16 ${y} L24 ${y + 8}`} fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" opacity={opacity} />
  )
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      {chevron(7, 1)}{chevron(13, 0.6)}{chevron(19, 0.3)}
    </svg>
  )
}
