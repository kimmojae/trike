import { useEffect, useRef } from 'react'
import { call, on } from './bridge'
import styles from './HtmlPreview.module.css'

/** Documents, sheets, slides, video and audio: what the page can't show itself. */
export const isQuickLook = (path: string) =>
  /\.(pdf|xlsx?|xlsm|numbers|docx?|pages|pptx?|key|rtfd?|epub|mov|mp4|m4v|webm|mp3|m4a|wav|aiff?|aac|flac|ttf|otf|woff2?)$/i.test(path)

/** A file shown as Finder's Quick Look shows it: the shell lays a native preview over this
    room. It is shown again when the file changes. */
export function QuickLook({ path, covered }: {
  path: string
  /** Something of the page's lies over the card, such as ⌘P, so the preview steps aside. */
  covered: boolean
}) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = box.current
    if (!el || covered) return
    const report = () => {
      const r = el.getBoundingClientRect()
      call('quickLookShow', { path, rect: { x: r.x, y: r.y, width: r.width, height: r.height } })
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(el)
    window.addEventListener('resize', report)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', report)
      call('quickLookHide')
    }
  }, [path, covered])

  useEffect(() => on('fsChanged', ({ paths }) => paths.includes(path) && call('quickLookReload')), [path])

  return <div className={styles.page} ref={box} />
}
