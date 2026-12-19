import { Head, Link, router, usePage } from '@inertiajs/react'
import {
  Activity, Building2, CalendarRange, Car, ChartColumn, Check, ChevronsUpDown, CircleMinus, ClipboardCheck, ClipboardList, Contact, FileSpreadsheet, FileText, Fuel,
  HandCoins, Handshake, HardHat, History, IdCard, KeyRound, Landmark, LayoutDashboard, Loader2, LogOut, type LucideIcon, MapPin, Menu, Monitor, Moon, NotebookPen,
  Package, PanelLeft, Percent, Plug, Receipt, ReceiptText, Route, Settings, ShoppingCart, SquareKanban, Store, Sun, TrendingUp, Truck,
  Users, UtensilsCrossed, Wallet, Wrench,
} from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BrandMark } from '@/components/brand-mark'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { GuideButton } from '@/components/guide'
import { Toaster } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'
import { setTheme } from '@/lib/theme'
import { useForm } from '@/lib/use-form'
import type { SharedProps } from '@/types'

/** Every page path of the menu, longest first, so the page shown marks its own item (a detail page marks its list). */
const pathOf = (href: string) => new URL(href, window.location.origin).pathname

/** Each menu label's icon (Navigation::MENUS, OwnerController::MENU); a label means the same page in every company. */
const ICONS: Record<string, LucideIcon> = {
  Dasbor: LayoutDashboard, Ringkasan: LayoutDashboard, 'Laba Rugi': TrendingUp, 'Laba per Truk': ChartColumn, Sopir: IdCard, Rute: Route,
  Bengkel: Wrench, Kantin: UtensilsCrossed, Piutang: HandCoins, Potongan: CircleMinus, Hutang: Landmark,
  'Kinerja Truk': Activity, 'Surat Tugas & Ritase': ClipboardList, 'Klaim Solar': Fuel, 'Biaya Lain': Receipt, 'Slip Sopir': FileText,
  'Settlement Mitra': Handshake, 'Tagihan Pelanggan': FileSpreadsheet, 'Gaji Karyawan': Wallet, Truk: Truck, 'Rute & Upah': Route,
  'Pit & Pelabuhan': MapPin, Pelanggan: Building2, Kontak: Contact, 'Pengaturan Hauling': Settings, Periode: CalendarRange,
  'Work Order': Wrench, 'Papan Mekanik': SquareKanban, 'Barang & Stok': Package, Pembelian: ShoppingCart, 'Stok Opname': ClipboardCheck,
  'Komisi Mekanik': Percent, Kendaraan: Car, Mekanik: HardHat, Kasir: Store, Penjualan: ReceiptText, 'Siapa Berutang': NotebookPen,
  'Riwayat Perubahan': History, 'Biaya Operasional': Plug,
}

const KIND_ICONS: Record<string, LucideIcon> = { Hauling: Truck, Bengkel: Wrench, Kantin: UtensilsCrossed }

/** The company switch: the current company (or Semua) on the button; Semua first, then each kind's companies with the user's role there. */
function CompanySwitcher({ companies, current, groupUrl }: { companies: SharedProps['companies']; current: string | null; groupUrl: string | null }) {
  const now = companies.find(c => c.code === current)
  const NowIcon = now ? KIND_ICONS[now.kind] ?? Store : LayoutDashboard
  const kinds = [...new Set(companies.map(c => c.kind))]
  const row = (href: string, Icon: LucideIcon, name: string, role: string | null, on: boolean) => (
    <DropdownMenuItem key={href} render={<Link href={href} />} className="gap-2">
      <Icon className="text-muted-foreground" />
      <span className="flex-1 truncate">{name}</span>
      {role && <span className="text-xs text-muted-foreground">{role}</span>}
      <Check className={cn('size-4', !on && 'invisible')} />
    </DropdownMenuItem>
  )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="min-w-0 gap-2 px-2.5" aria-label={`Perusahaan: ${now?.name ?? 'Semua perusahaan'}`} />}>
        <NowIcon className="shrink-0" />
        <span className="truncate font-semibold">{now?.name ?? 'Semua perusahaan'}</span>
        <ChevronsUpDown className="shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-64">
        {groupUrl && <DropdownMenuGroup>{row(groupUrl, LayoutDashboard, 'Semua perusahaan', null, !now)}</DropdownMenuGroup>}
        {kinds.map(kind => (
          <DropdownMenuGroup key={kind}>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">{kind}</DropdownMenuLabel>
            {companies.filter(c => c.kind === kind).map(c => row(route('dashboard', { company: c.code }), KIND_ICONS[c.kind] ?? Store, c.name, c.role, c.code === current))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The account menu's Ganti kata sandi; the owner still sets anyone's at Pengguna & peran. */
function PasswordDialog({ onClose }: { onClose: () => void }) {
  const form = useForm({ current_password: '', password: '', password_confirmation: '' })
  const field = (key: keyof typeof form.data, label: string, autoComplete: string) => (
    <Field label={label} required error={form.errors[key]}>
      <Input type="password" autoComplete={autoComplete} autoFocus={key === 'current_password'} value={form.data[key]} onChange={e => form.setData(key, e.target.value)} />
    </Field>
  )
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ganti kata sandi</DialogTitle>
          <DialogDescription>Minimal 8 karakter. Perangkat lain yang masuk dengan akun ini akan dikeluarkan.</DialogDescription>
        </DialogHeader>
        <form id="password-form" className="grid gap-4" onSubmit={e => (e.preventDefault(), form.put(route('password.update'), { preserveScroll: true, onSuccess: onClose }))}>
          {field('current_password', 'Kata sandi sekarang', 'current-password')}
          {field('password', 'Kata sandi baru', 'new-password')}
          {field('password_confirmation', 'Ulangi kata sandi baru', 'new-password')}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="password-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The menu as a list: in the left sidebar on wide screens, in the slide-out sheet on phones (user, 2026-11-09). */
function NavList({ nav, dasbor, here }: { nav: SharedProps['nav']; dasbor: string | null; here: string }) {
  const paths = nav.flatMap(g => g.items.map(i => pathOf(i.href)))
  const current = here === (dasbor && pathOf(dasbor)) ? null : paths.filter(p => here === p || here.startsWith(p + '/')).sort((a, b) => b.length - a.length)[0]
  const link = (href: string, label: string, on: boolean) => {
    const Icon = ICONS[label] ?? ICONS[label.split(' · ')[0]] // "Kinerja Truk · H2": a second company's item
    return (
      <Link key={label} href={href} aria-current={on ? 'page' : undefined}
        className={cn('flex items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors hover:bg-muted lg:py-1.5', on ? 'bg-muted font-medium text-foreground' : 'text-foreground/80')}>
        {Icon ? <Icon className={cn('size-4 shrink-0', !on && 'text-muted-foreground')} /> : <span className="size-4 shrink-0" />}{label}
      </Link>
    )
  }
  return (
    // a line between groups (user, 2026-11-09); taller rows below lg, for a thumb
    <nav className="grid gap-3 [&>*+*]:border-t [&>*+*]:pt-3">
      {dasbor && link(dasbor, 'Dasbor', here === pathOf(dasbor))}
      {nav.map(g => (
        <div key={g.group} className="grid gap-0.5">
          <div className="px-2 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{g.group}</div>
          {g.items.map(i => link(i.href, i.label, pathOf(i.href) === current))}
        </div>
      ))}
    </nav>
  )
}

/** The page frame: a slim top bar (company, user) over the menu sidebar and the content. */
export default function AppLayout({ title, description, hideTitle, facts, actions, pin, active, children }: {
  title: string
  description?: ReactNode
  /** a dashboard shows no heading or description (user, 2026-11-27: they only take space): the title stays for the tab and screen readers */
  hideTitle?: boolean
  /** the title row (with a period picker in its actions) stays under the top bar while the page scrolls */
  pin?: boolean
  /** a document's key facts (date, truck, driver, …) as [label, value]: shown big under the title, not as a grey line (user, 2026-11-03) */
  facts?: [string, ReactNode][]
  actions?: ReactNode
  /** the menu group of the page; the sidebar marks the page itself from the URL */
  active?: string
  children: ReactNode
}) {
  const { props: { auth, companies, company, role, groupUrl, canManageUsers, devUsers, nav, flash, can, overdueClose }, url } = usePage<SharedProps>()
  const sees = can.includes('reports') // no Dasbor for Kasir: it's sales and margin
  const dasbor = company && sees ? route('dashboard') : null
  const here = url.split('?')[0]
  const hasMenu = nav.length > 0
  // hidden or shown per browser, so a wide table can take the whole screen
  const [side, setSide] = useState(() => { try { return localStorage.getItem('armada.sidebar') !== 'off' } catch { return true } })
  const [changingPassword, setChangingPassword] = useState(false)
  const toggleSide = () => setSide(v => { try { localStorage.setItem('armada.sidebar', v ? 'off' : 'on') } catch { /* private window */ } return !v })

  useEffect(() => {
    flash.success && toast.success(flash.success)
    flash.error && toast.error(flash.error)
  }, [flash])

  const initials = (auth.user?.name ?? '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
  return (
    <div className="min-h-svh bg-muted/40">
      <Head title={title} />
      <header className="sticky top-0 z-40 border-b print:hidden bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/80">
        <div className="flex h-14 items-center gap-1 px-3 md:px-6">
          <Sheet>
            <SheetTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" aria-label="Menu" />}><Menu /></SheetTrigger>
            <SheetContent side="left" className="w-72 overflow-y-auto">
              <SheetHeader><SheetTitle>{company?.name ?? 'Semua perusahaan'}</SheetTitle></SheetHeader>
              <div className="px-2 pb-6"><NavList nav={nav} dasbor={dasbor} here={here} /></div>
            </SheetContent>
          </Sheet>
          {hasMenu && <Button variant="ghost" size="icon" className="hidden lg:inline-flex" aria-label={side ? 'Sembunyikan menu' : 'Tampilkan menu'} aria-pressed={side} onClick={toggleSide}><PanelLeft /></Button>}

          <Link href={route('home')} className="mr-1 hidden shrink-0 sm:flex items-center gap-2 font-extrabold tracking-tight">
            <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground"><BrandMark className="size-5" /></span>
            <span className="hidden sm:inline">armada</span>
          </Link>

          {/* company switch: a drop-down grouped by kind, so more companies fit (user, 2026-11-11); a single-company user just sees its name */}
          {(company || groupUrl) && (companies.length > 1 || groupUrl
            ? <CompanySwitcher companies={companies} current={company?.code ?? null} groupUrl={groupUrl} />
            : <span className="px-2 text-sm font-semibold">{company?.name}</span>)}


          <div className="ml-auto flex shrink-0 items-center gap-1">
            <GuideButton title={title} />
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="rounded-full" aria-label="Akun" />}>
                <span className="grid size-8 place-items-center rounded-full bg-muted text-xs font-semibold">{initials}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-52">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    <div className="font-medium text-foreground">{auth.user?.name}</div>
                    <div className="text-xs font-normal">{auth.user?.email}</div>
                    {role && role !== auth.user?.name && <div className="mt-1 text-xs font-medium text-foreground">{role}</div>}
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {canManageUsers && <><DropdownMenuItem render={<Link href={route('users.index')} />}><Users /> Pengguna & peran</DropdownMenuItem><DropdownMenuItem render={<Link href={route('companies.index')} />}><Building2 /> Perusahaan</DropdownMenuItem><DropdownMenuSeparator /></>}
                <DropdownMenuItem onClick={() => setChangingPassword(true)}><KeyRound /> Ganti kata sandi</DropdownMenuItem>
                <DropdownMenuSeparator />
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
      {changingPassword && <PasswordDialog onClose={() => setChangingPassword(false)} />}

      <div className="flex">
      {hasMenu && side && (
        <aside className="sticky top-14 hidden h-[calc(100svh-3.5rem)] w-56 shrink-0 overflow-y-auto border-r bg-background px-2 py-4 lg:block print:hidden">
          <NavList nav={nav} dasbor={dasbor} here={here} />
        </aside>
      )}
      <main className="mx-auto grid min-w-0 max-w-[1600px] flex-1 grid-cols-[minmax(0,1fr)] content-start gap-5 p-4 md:p-6">
        {/* the actions stay on the right on every page: a long description wraps beside them instead of pushing them under it.
            On a phone each action is its own item in the row (user, 2026-12-19): the first sits beside the title, a wide one (a period
            picker) takes the next line, instead of the whole group dropping under the title and stacking */}
        {hideTitle && <h1 className="sr-only">{title}</h1>}
        {(!hideTitle || actions) && (
          <div className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:items-end', pin && 'sticky top-14 z-30 -mx-4 -my-2 border-b bg-[color-mix(in_oklch,var(--muted)_40%,var(--background))] px-4 py-2 md:-mx-6 md:px-6')}>
            {!hideTitle && (
              // a long title (a document number, an item's code and name) takes the whole row on a phone and its actions go under it,
              // instead of wrapping into five lines beside them (user, 2026-12-19)
              <div className={cn('min-w-0 sm:flex-[1_1_20rem]', title.length > 22 ? 'flex-[1_1_100%]' : 'flex-[1_1_9rem]')}>
                <h1 className="text-xl font-semibold tracking-tight break-words sm:text-2xl">{title}</h1>
                {description && <div className="text-sm text-muted-foreground">{description}</div>}
              </div>
            )}
            {actions && <div className="contents sm:ml-auto sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:gap-2">{actions}</div>}
          </div>
        )}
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
        {overdueClose && (
          // closing is optional; this is the nudge (user, 2026-11-23)
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm text-amber-900 print:hidden dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            <div className="min-w-0 flex-[1_1_20rem]">
              <div className="font-semibold">{overdueClose.periods.join(', ')} sudah berakhir tetapi belum dikunci</div>
              <div>Kunci sampai {overdueClose.untilLabel} agar data lama tidak berubah{company?.kind === 'HL' ? ' dan leasing truk tercatat' : ''}.
                {overdueClose.open > 0 ? ` Masih ada ${overdueClose.open} hal yang belum selesai.` : ' Semua dokumen periode sudah dibuat.'}</div>
            </div>
            {!url.startsWith(pathOf(route('shared.periods.index'))) && (
              <Button variant="outline" size="sm" render={<Link href={route('shared.periods.index')} />}>Buka Periode</Button>
            )}
          </div>
        )}
        {children}
      </main>
      </div>
      <Toaster richColors position="bottom-right" /* top-right covered the account button */ />
    </div>
  )
}
