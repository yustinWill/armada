import '../css/app.css'

import { createInertiaApp } from '@inertiajs/react'
import type { ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { setBusinessTz } from '@/lib/format'
import { initTheme } from '@/lib/theme'

const pages = import.meta.glob<{ default: ComponentType }>('./pages/**/*.tsx')

// the viewer's time zone, for the server to read times typed in a form (work order in/out, the kasir's shift hours);
// everything shown is formatted in the browser already (user, 2026-11-03)
document.cookie = `tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}; path=/; max-age=31536000; SameSite=Lax`

/**
 * route('x') fills {company} from Ziggy's defaults, which the server writes once, on the first full page load.
 * After signing in, or switching company, Inertia changes pages without reloading, so set the default from each
 * page's company right before the page renders (it builds its links while rendering); otherwise links break
 * (no company) or point at the previous company. The page's business zone goes to lib/format's today() the same way.
 */
declare const Ziggy: { defaults: Record<string, unknown> } | undefined // a top-level const from @routes, not a window property

const syncCompany = (props: { company?: { code: string } | null; businessTz?: string }) => {
  if (typeof Ziggy !== 'undefined') Ziggy.defaults = { ...Ziggy.defaults, company: props.company?.code }
  setBusinessTz(props.businessTz)
}

createInertiaApp({
  title: title => (title ? `${title} · armada` : 'armada'),
  resolve: async name => (await pages[`./pages/${name}.tsx`]()).default,
  setup({ el, App, props }) {
    createRoot(el!).render(
      <App {...props}>
        {({ Component, props: page, key }) => {
          syncCompany(page as Parameters<typeof syncCompany>[0])
          return <Component key={key} {...page} />
        }}
      </App>,
    )
  },
  progress: { color: '#2563eb' },
})

initTheme()
