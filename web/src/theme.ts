import type { Theme } from './bridge'

let applied: string[] = []

/** Puts the Rex theme's CSS variables on :root, replacing the previous theme's. */
export function applyTheme(theme: Theme | null) {
  const root = document.documentElement.style
  applied.forEach((name) => root.removeProperty(name))
  applied = Object.keys(theme?.css ?? {})
  for (const [name, value] of Object.entries(theme?.css ?? {})) root.setProperty(name, value)
  const appearance = theme?.appearance === 'light' ? 'light' : 'dark'
  document.documentElement.style.colorScheme = appearance
  document.documentElement.dataset.appearance = appearance
}
