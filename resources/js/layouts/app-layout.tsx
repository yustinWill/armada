import { Head, Link, router, usePage } from '@inertiajs/react'
import { Check, ChevronDown, LogOut, Menu, Monitor, Moon, Sun, Users } from 'lucide-react'
import { type ReactNode, useEffect } from 'react'
import { toast } from 'sonner'
import { BrandMark } from '@/components/brand-mark'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Toaster } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'
import { setTheme } from '@/lib/theme'
import type { SharedProps } from '@/types'

/** The page frame: one slim top bar (company, menus, user) above full-width content. */
export default function AppLayout({ title, description, facts, actions, active, children }: {
  title: string
  description?: ReactNode
  /** a document's key facts (date, truck, driver, …) as [label, value]: shown big under the title, not as a grey line (user, 2026-11-03) */
  facts?: [string, ReactNode][]
  actions?: ReactNode
  /** the menu group to highlight, e.g. "Harian" */
  active?: string
  children: ReactNode
}) {
  const { auth, companies, company, role, groupUrl, canManageUsers, devUsers, nav, flash, can } = usePage<SharedProps>().props
  const sees = can.includes('reports') // no Dasbor for Kasir: it's sales and margin

  useEffect(() => {
    flash.success && toast.success(flash.success)
    flash.error && toast.error(flash.error)
  }, [flash])

  const initials = (auth.user?.name ?? '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
  const item = (i: SharedProps['nav'][number]['items'][number]) => <Link href={i.href}>{i.label}</Link>

  return (
    <div className="min-h-svh bg-muted/40">
      <Head title={title} />
      <header className="sticky top-0 z-40 border-b print:hidden bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/80">
        <div className="flex h-14 items-center gap-1 px-3 md:px-6">
          <Sheet>
            <SheetTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" aria-label="Menu" />}><Menu /></SheetTrigger>
            <SheetContent side="left" className="w-72 overflow-y-auto">
              <SheetHeader><SheetTitle>{company?.name}</SheetTitle></SheetHeader>
              <nav className="grid gap-4 px-4 pb-6">
                {company && sees && <Link href={route('dashboard')} className="text-sm font-medium">Dasbor</Link>}
                {nav.map(g => (
                  <div key={g.group} className="grid gap-1">
                    <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{g.group}</div>
                    {g.items.map(i => <div key={i.label} className="text-sm [&_a]:flex [&_a]:items-center [&_a]:gap-2 [&_a]:py-1">{item(i)}</div>)}
                  </div>
                ))}
              </nav>
            </SheetContent>
          </Sheet>

          <Link href={route('home')} className="mr-1 flex shrink-0 items-center gap-2 font-extrabold tracking-tight">
            <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground"><BrandMark className="size-5" /></span>
            <span className="hidden sm:inline">armada</span>
          </Link>

          {/* company switch: one click between the user's companies; a single-company user just sees its name */}
          {(company || groupUrl) && (companies.length > 1 || groupUrl ? (
            <div role="tablist" aria-label="Perusahaan" className="no-scrollbar flex min-w-0 items-center overflow-x-auto rounded-lg bg-muted p-0.5">
              {groupUrl && (
                <Link href={groupUrl} role="tab" aria-selected={!company} title="Semua perusahaan"
                  className={cn('shrink-0 rounded-md px-2.5 py-1 text-sm font-medium transition-colors', !company ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                  Semua
                </Link>
              )}
              {companies.map(c => (
                <Link key={c.code} href={route('dashboard', { company: c.code })} role="tab" aria-selected={c.code === company?.code} title={c.name}
                  className={cn('shrink-0 rounded-md px-2.5 py-1 text-sm font-medium transition-colors',
                    c.code === company?.code ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                  {c.short}
                </Link>
              ))}
            </div>
          ) : <span className="px-2 text-sm font-semibold">{company?.name}</span>)}

          <nav className="ml-2 hidden items-center gap-0.5 lg:flex">
            {company && sees && (
              <Button variant={!active ? 'secondary' : 'ghost'} size="sm" render={<Link href={route('dashboard')} />}>Dasbor</Button>
            )}
            {nav.map(g => (
              <DropdownMenu key={g.group}>
                <DropdownMenuTrigger render={<Button variant={active === g.group ? 'secondary' : 'ghost'} size="sm" />}>
                  {g.group} <ChevronDown className="size-3.5 opacity-60" />
                </DropdownMenuTrigger>
                <DropdownMenuContent className="min-w-52">
                  {g.items.map(i => <DropdownMenuItem key={i.label} render={item(i)} />)}
                </DropdownMenuContent>
              </DropdownMenu>
            ))}
          </nav>

          <div className="ml-auto shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="rounded-full" aria-label="Akun" />}>
                <span className="grid size-8 place-items-center rounded-full bg-muted text-xs font-semibold">{initials}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-52">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    <div className="font-medium text-foreground">{auth.user?.name}</div>
                    <div className="text-xs font-normal">{auth.user?.email}</div>
                    {role && <div className="mt-1 text-xs font-medium text-foreground">{role}{company ? ` · ${company.name}` : ''}</div>}
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {canManageUsers && <><DropdownMenuItem render={<Link href={route('users.index')} />}><Users /> Pengguna & peran</DropdownMenuItem><DropdownMenuSeparator /></>}
                <DropdownMenuItem onClick={() => setTheme('light')}><Sun /> Terang</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('dark')}><Moon /> Gelap</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('system')}><Monitor /> Ikuti sistem</DropdownMenuItem>
                <DropdownMenuSeparator />
                {devUsers ? (
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Masuk sebagai</DropdownMenuLabel>
                    {devUsers.map(u => (
                      <DropdownMenuItem key={u.id} onClick={() => u.id !== auth.user?.id && router.post(route('login.switch', { user: u.id }))}>
                        <Check className={cn(u.id !== auth.user?.id && 'invisible')} />
                        <span>{u.name} <span className="text-xs text-muted-foreground">· {u.role || 'tanpa peran'}</span></span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                ) : <DropdownMenuItem onClick={() => router.post(route('logout'))}><LogOut /> Keluar</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)] gap-5 p-4 md:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {description && <div className="text-sm text-muted-foreground">{description}</div>}
          </div>
          {actions && <div className={cn('flex flex-wrap items-center gap-2')}>{actions}</div>}
        </div>
        {facts && (
          <dl className="-mt-1 flex flex-wrap gap-x-10 gap-y-3 rounded-xl border bg-card px-5 py-3.5">
            {facts.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
                <dd className="text-base font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {children}
      </main>
      <Toaster richColors position="bottom-right" /* top-right covered the account button */ />
    </div>
  )
}
