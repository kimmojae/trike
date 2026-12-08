import { useEffect, useRef } from 'react'
import { call } from './bridge'
import { iconFor } from './sidebar/icons'
import { nameOf } from './sidebar/Sidebar'
import styles from './Tabs.module.css'
import { X } from 'lucide-react'

/** The open files of a folder, along the top of the card (FileTab in the Doop design). */
export function Tabs({ tabs, active, preview, onSelect, onPin, onClose }: {
  tabs: string[]
  active: string | null
  /** The single-click tab that the next single click replaces; its name is in italics. */
  preview: string | null
  onSelect: (path: string) => void
  onPin: (path: string) => void
  /** Missing for a single open file, which has nothing to go back to. */
  onClose?: (path: string) => void
}) {
  const row = useRef<HTMLDivElement>(null)

  useEffect(() => {
    row.current?.querySelector(`.${styles.active}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, tabs])

  return (
    <div className={styles.tabs} ref={row}>
      {tabs.map((path) => {
        const classes = [styles.tab, path === active && styles.active, path === preview && styles.preview]
        return (
          <div
            key={path}
            className={classes.filter(Boolean).join(' ')}
            title={path}
            data-no-drag
            onClick={() => onSelect(path)}
            onDoubleClick={() => onPin(path)}
            onAuxClick={(event) => event.button === 1 && onClose?.(path)}
            onContextMenu={(event) => {
              event.preventDefault()
              call('contextMenu', { path, kind: 'file' })
            }}
          >
            <img className={styles.icon} src={iconFor(nameOf(path), false)} alt="" />
            <span className={styles.name}>{nameOf(path)}</span>
            {onClose && (
              <button
                className={styles.close}
                title="Close Tab (⌘W)"
                onClick={(event) => {
                  event.stopPropagation()
                  onClose(path)
                }}
              >
                <X size={12} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
