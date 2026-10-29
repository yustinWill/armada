// Light/dark: follows the system unless the user picked one (stored per browser).
type Theme = 'light' | 'dark' | 'system'

const read = (): Theme => {
  try {
    return (localStorage.getItem('theme') as Theme) || 'system'
  } catch {
    return 'system'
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
