import { useEffect, useRef } from 'react'
import { call, on } from './bridge'
import styles from './HtmlPreview.module.css'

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

  useEffect(() => {
    const el = box.current
    if (!el || covered) return
    const report = () => {
      const r = el.getBoundingClientRect()
      call('browserShow', { key, file: path, readAccess, rect: { x: r.x, y: r.y, width: r.width, height: r.height } })
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(el)
    window.addEventListener('resize', report)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', report)
      call('browserHide')
    }
  }, [key, path, readAccess, covered])

  useEffect(() => on('fsChanged', ({ paths }) => paths.includes(path) && call('browserGo', { key, action: 'reload' })), [key, path])

  return <div className={styles.page} ref={box} />
}
