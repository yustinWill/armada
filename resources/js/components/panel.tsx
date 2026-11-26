import { Link } from '@inertiajs/react'
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { InfoTip } from '@/components/info-tip'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

/** A chart's card on every dashboard (user, 2026-11-26: the same card everywhere): its title, what it means in the ⓘ, and "Detail" for all of it. */
export function Panel({ title, explain, href, detail = 'Detail', badge, className, children }: { title: string; explain: ReactNode; href?: string; detail?: string; badge?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">{title} <InfoTip>{explain}</InfoTip> {badge}</CardTitle>
        {href && <CardAction><Button variant="ghost" size="sm" render={<Link href={href} />}>{detail} <ArrowRight /></Button></CardAction>}
      </CardHeader>
      <CardContent className="flex-1 text-sm">{children}</CardContent>
    </Card>
  )
}
