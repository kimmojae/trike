import { useEffect, useRef } from 'react'
import { Check, Settings2 } from 'lucide-react'
import { call } from '../bridge'
import { SFSymbol } from '../SFSymbol'
import styles from './SpaceMenu.module.css'

export type SpaceEntry = { name: string; icon: string }

/** The spaces above the sidebar's foot, as Arc's profile menu: each to go to, the one shown
    ticked, and Settings to change them. Esc or a click outside closes it. */
export function SpaceMenu({ spaces, current, anchor, onPick, onClose }: {
  spaces: SpaceEntry[]
  current: number
  anchor: DOMRect
  onPick: (index: number) => void
  onClose: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    <div className={styles.backdrop} onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={box}
        className={styles.menu}
        style={{ left: anchor.left, bottom: window.innerHeight - anchor.top + 6 }}
        tabIndex={-1}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
      >
        <div className={styles.heading}>Spaces</div>
        {spaces.map((space, index) => (
          <button
            key={space.name}
            className={styles.row}
            onClick={() => {
              onPick(index)
              onClose()
            }}
          >
            <span className={styles.icon}>
              <SFSymbol name={space.icon} size={14} />
            </span>
            <span className={styles.name}>{space.name}</span>
            {index === current && <Check size={13} className={styles.check} />}
            {index < 9 && <kbd className={styles.key}>⌃{index + 1}</kbd>}
          </button>
        ))}
        <div className={styles.divider} />
        <button
          className={styles.row}
          onClick={() => {
            call('showSettings', 'spaces')
            onClose()
          }}
        >
          <span className={styles.icon}>
            <Settings2 size={14} />
          </span>
          <span className={styles.name}>Edit Spaces…</span>
        </button>
      </div>
    </div>
  )
}
