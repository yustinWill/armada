// Light/dark: light unless the user picked dark or 'Ikuti sistem' in the account menu (stored per browser; user, 2026-10-30).
type Theme = 'light' | 'dark' | 'system'

const read = (): Theme => {
  try {
    return (localStorage.getItem('theme') as Theme) || 'light'
  } catch {
    return 'light'
  }
}

export const applyTheme = (theme: Theme = read()) => {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
}

export const setTheme = (theme: Theme) => {
  try {
    localStorage.setItem('theme', theme)
  } catch {
    /* private mode: still applies for this page */
  }
  applyTheme(theme)
}

export const initTheme = () => {
  applyTheme()
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme())
}

export const currentTheme = read
