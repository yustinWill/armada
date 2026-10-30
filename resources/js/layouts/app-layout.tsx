import { Head, Link, router, usePage } from '@inertiajs/react'
import { Check, ChevronDown, ExternalLink, LogOut, Menu, Monitor, Moon, Sun, Truck } from 'lucide-react'
import { type ReactNode, useEffect } from 'react'
import { toast } from 'sonner'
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
export default function AppLayout({ title, description, actions, active, children }: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  /** the menu group to highlight, e.g. "Harian" */
  active?: string
  children: ReactNode
}) {
  const { auth, companies, company, nav, flash } = usePage<SharedProps>().props

  useEffect(() => {
    flash.success && toast.success(flash.success)
    flash.error && toast.error(flash.error)
  }, [flash])

  const initials = (auth.user?.name ?? '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
  const item = (i: SharedProps['nav'][number]['items'][number]) =>
    i.legacy ? <a href={i.href}>{i.label} <ExternalLink className="ml-auto size-3 opacity-40" /></a> : <Link href={i.href}>{i.label}</Link>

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
                {company && <Link href={route('dashboard')} className="text-sm font-medium">Dasbor</Link>}
                {nav.map(g => (
                  <div key={g.group} className="grid gap-1">
                    <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{g.group}</div>
                    {g.items.map(i => <div key={i.label} className="text-sm [&_a]:flex [&_a]:items-center [&_a]:gap-2 [&_a]:py-1">{item(i)}</div>)}
                  </div>
                ))}
              </nav>
            </SheetContent>
          </Sheet>

          <Link href={route('home')} className="mr-1 flex items-center gap-2 font-extrabold tracking-tight">
            <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground"><Truck className="size-4" /></span>
            <span className="hidden sm:inline">armada</span>
          </Link>

          {company && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="font-semibold" />}>
                {company.name} {companies.length > 1 && <ChevronDown className="size-3.5 opacity-60" />}
              </DropdownMenuTrigger>
              {companies.length > 1 && (
                <DropdownMenuContent>
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Perusahaan</DropdownMenuLabel>
                    {companies.map(c => (
                      <DropdownMenuItem key={c.code} onClick={() => router.visit(route('dashboard', { company: c.code }))}>
                        {c.name} {c.code === company.code && <Check className="ml-auto" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              )}
            </DropdownMenu>
          )}

          <nav className="ml-2 hidden items-center gap-0.5 lg:flex">
            {company && (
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

          <div className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="rounded-full" aria-label="Akun" />}>
                <span className="grid size-8 place-items-center rounded-full bg-muted text-xs font-semibold">{initials}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-52">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    <div className="font-medium text-foreground">{auth.user?.name}</div>
                    <div className="text-xs font-normal">{auth.user?.email}</div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setTheme('light')}><Sun /> Terang</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('dark')}><Moon /> Gelap</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('system')}><Monitor /> Ikuti sistem</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.post(route('logout'))}><LogOut /> Keluar</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1600px] gap-5 p-4 md:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {description && <div className="text-sm text-muted-foreground">{description}</div>}
          </div>
          {actions && <div className={cn('flex flex-wrap items-center gap-2')}>{actions}</div>}
        </div>
        {children}
      </main>
      <Toaster richColors position="top-right" />
    </div>
  )
}
