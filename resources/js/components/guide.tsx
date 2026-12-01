import { usePage } from '@inertiajs/react'
import { CircleHelp } from 'lucide-react'
import { Fragment, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useCan } from '@/lib/can'
import { type Guide, guideFor } from '@/lib/guide'

/** `**Simpan**` → a strong button name; the rest stays text */
const Text = ({ children }: { children: string }) => (
  <>{children.split('**').map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-foreground">{part}</strong> : <Fragment key={i}>{part}</Fragment>))}</>
)

/** The top bar's Panduan: shown only where the page has a guide, loaded when opened. */
export function GuideButton({ title }: { title: string }) {
  const { component } = usePage()
  const load = guideFor(component)
  const [loaded, setLoaded] = useState<{ component: string; guide: Guide } | null>(null)
  if (!load) return null

  const guide = loaded?.component === component ? loaded.guide : null
  const open = (on: boolean) => on && !guide && load().then(m => setLoaded({ component, guide: m.default }))
  return (
    <Sheet onOpenChange={open}>
      <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Panduan halaman ini" title="Panduan" />}><CircleHelp /></SheetTrigger>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Panduan: {title}</SheetTitle>
          {guide && <SheetDescription><Text>{guide.purpose}</Text></SheetDescription>}
        </SheetHeader>
        {guide && <GuideBody guide={guide} />}
      </SheetContent>
    </Sheet>
  )
}

function GuideBody({ guide }: { guide: Guide }) {
  const can = useCan()
  const tasks = (guide.tasks ?? []).filter(t => !t.can || can(t.can))
  return (
    <div className="grid gap-6 px-4 pb-8 text-sm">
      <p className="text-xs text-muted-foreground">Dipakai oleh: <span className="font-medium text-foreground">{guide.who}</span></p>
      {tasks.length > 0 && (
        <section className="grid gap-4">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Cara</h3>
          {tasks.map(t => (
            <div key={t.title} className="grid gap-1.5">
              <div className="font-semibold">{t.title}</div>
              <ol className="grid list-decimal gap-1 pl-5 marker:text-muted-foreground">
                {t.steps.map(s => <li key={s}><Text>{s}</Text></li>)}
              </ol>
              {t.result && <p className="rounded-md bg-muted px-3 py-2 text-xs"><span className="font-medium">Hasilnya: </span><Text>{t.result}</Text></p>}
            </div>
          ))}
        </section>
      )}
      {guide.terms && guide.terms.length > 0 && (
        <section className="grid gap-2">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Arti angka dan tanda</h3>
          <dl className="grid gap-2">
            {guide.terms.map(([term, meaning]) => (
              <div key={term}><dt className="font-semibold">{term}</dt><dd className="text-muted-foreground"><Text>{meaning}</Text></dd></div>
            ))}
          </dl>
        </section>
      )}
      {guide.notes && guide.notes.length > 0 && (
        <section className="grid gap-2">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Perlu diingat</h3>
          <ul className="grid list-disc gap-1 pl-5 marker:text-muted-foreground">
            {guide.notes.map(n => <li key={n}><Text>{n}</Text></li>)}
          </ul>
        </section>
      )}
    </div>
  )
}
