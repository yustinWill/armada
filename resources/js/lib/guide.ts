import type { Ability } from '@/types'

/**
 * A page's Panduan (user, 2026-12-01: a guide per page, in the app). One file per page under `resources/js/guides/`,
 * at the page's own path (`pages/hauling/trips/index.tsx` → `guides/hauling/trips/index.ts`); a detail page without
 * its own guide shows its list's (`…/show` → `…/index`). Text is Bahasa; `**tebal**` marks a button or menu name.
 */
export type Guide = {
  /** one or two sentences: what the page is for and when to open it */
  purpose: string
  /** the roles that use it, as they read in the account menu (Kepala, Admin, Kasir, Akuntan, Pemilik) */
  who: string
  /** the jobs done here, each a few steps; `can` hides a task from a role that can't do it */
  tasks?: { title: string; can?: Ability; steps: string[]; result?: string }[]
  /** what the figures, columns or colours mean: [the name on screen, its meaning] */
  terms?: [string, string][]
  /** rules worth knowing before acting (locks, undo, what a choice changes elsewhere) */
  notes?: string[]
}

const files = import.meta.glob<{ default: Guide }>('../guides/**/*.ts')

/** the loader of a page's guide, or null when it has none */
export function guideFor(component: string): (() => Promise<{ default: Guide }>) | null {
  const at = (c: string) => files[`../guides/${c}.ts`] ?? null
  return at(component) ?? (component.endsWith('/index') ? null : at(component.replace(/[^/]+$/, 'index')))
}
