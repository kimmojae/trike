import { useRef } from 'react'
import { call, touches, useBridgeEvent } from './bridge'
import { useOverlay } from './useOverlay'
import styles from './HtmlPreview.module.css'

/** Documents, sheets, slides and video: what the page can’t show itself. */
export const isQuickLook = (path: string) =>
  /\.(pdf|xlsx?|xlsm|numbers|docx?|pages|pptx?|key|rtfd?|epub|mov|mp4|m4v|webm|ttf|otf|woff2?)$/i.test(path)

/** A file shown as Finder's Quick Look shows it: the shell lays a native preview over this
    room. It is shown again when the file changes. */
export function QuickLook({ path, covered }: {
  path: string
  /** Something of the page's lies over the card, such as ⌘P, so the preview steps aside. */
  covered: boolean
}) {
  const box = useRef<HTMLDivElement>(null)

  useOverlay(
    box,
    covered ? null : (rect) => call('quickLookShow', { path, rect }),
    () => call('quickLookHide'),
    [path, covered],
  )

  useBridgeEvent('fsChanged', (change) => touches(change, path) && call('quickLookReload'))

  return <div className={styles.page} ref={box} />
}
