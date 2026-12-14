import { useEffect, useRef, useState } from 'react'
import { call, on } from './bridge'
import { useOverlay } from './useOverlay'
import styles from './HtmlPreview.module.css'

/** Trike's thin scroll bars, as the Markdown page has them, in the theme's colours now: an HTML
    file's own are the system's wide ones. Only the bars; the page is left as it is. */
function scrollbars() {
  const css = getComputedStyle(document.documentElement)
  const thumb = css.getPropertyValue('--super-border-strong').trim()
  const hover = css.getPropertyValue('--super-scrollbar-hover').trim() || thumb
  if (!thumb) return undefined
  return `::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }
::-webkit-scrollbar-thumb { border: 3px solid transparent; border-radius: 5px; background: rgb(${thumb}) padding-box; }
::-webkit-scrollbar-thumb:hover { background-color: rgb(${hover}); }`
}

/** An HTML file rendered as a page: the shell lays a web view of the file over this room,
    able to read the files under `readAccess` (its stylesheets, scripts, images). The page
    reloads when the file changes. */
export function HtmlPreview({ path, readAccess, covered }: {
  path: string
  readAccess: string
  /** Something of the page's lies over the card, such as ⌘P, so the web view steps aside. */
  covered: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const key = `file:${path}`
  // The theme changed (light or dark too): the scroll bars take its colours.
  const [theme, setTheme] = useState(0)
  useEffect(() => on('theme', () => setTheme((n) => n + 1)), [])

  useOverlay(
    box,
    covered ? null : (rect) => call('browserShow', { key, file: path, readAccess, rect, style: scrollbars() }),
    () => call('browserHide'),
    [key, path, readAccess, covered, theme],
  )

  useEffect(() => on('fsChanged', ({ paths }) => paths.includes(path) && call('browserGo', { key, action: 'reload' })), [key, path])

  return <div className={styles.page} ref={box} />
}
