import type { CSSProperties, KeyboardEvent, ReactNode, Ref } from 'react'
import styles from './Popover.module.css'

/** A menu or picker over the window, drawn as macOS draws one: a click outside or Esc closes
    it. It grows out of its anchor, down from under it or, with `rise`, up from above it. Until
    `ready` only the click outside is there, so it opens at its size instead of growing into it. */
export function Popover({ className, style, rise, ready = true, tabIndex, ref, onKeyDown, onClose, children }: {
  /** Its size and the rest of its look. */
  className: string
  /** Where it is. */
  style: CSSProperties
  rise?: boolean
  ready?: boolean
  tabIndex?: number
  ref?: Ref<HTMLDivElement>
  /** Its own keys, Esc among them; without, Esc alone closes it. */
  onKeyDown?: (event: KeyboardEvent) => void
  onClose: () => void
  children: ReactNode
}) {
  return (
    <div className={styles.backdrop} onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      {ready && (
        <div
          ref={ref}
          className={[styles.popover, rise && styles.rise, className].filter(Boolean).join(' ')}
          style={style}
          tabIndex={tabIndex}
          onKeyDown={onKeyDown ?? ((event) => event.key === 'Escape' && onClose())}
        >
          {children}
        </div>
      )}
    </div>
  )
}

/** A line between a popover's parts. */
export const PopoverDivider = () => <div className={styles.divider} />
