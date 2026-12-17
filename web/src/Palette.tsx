import type { ReactNode } from 'react'
import { Command } from 'cmdk'
import { Search } from 'lucide-react'
import styles from './Palette.module.css'

/** A palette over the card, as VS Code's: a field, the list it narrows, and the keys at its
    foot. A click outside or Esc closes it; the list is filtered by its owner. */
export function Palette({ label, query, onQuery, placeholder, scope, empty, action, onClose, children }: {
  label: string
  query: string
  onQuery: (query: string) => void
  placeholder: string
  /** Beside the field, at its right. */
  scope?: ReactNode
  /** What the list says when nothing matches. */
  empty: string
  /** What ↵ does, at the foot. */
  action: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <div className={styles.backdrop} onMouseDown={onClose}>
      <Command
        className={styles.palette}
        shouldFilter={false}
        loop
        label={label}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
      >
        <div className={styles.search}>
          <Search size={15} />
          <Command.Input autoFocus value={query} onValueChange={onQuery} placeholder={placeholder} />
          {scope}
        </div>
        <Command.List className={styles.list}>
          <Command.Empty className={styles.empty}>{empty}</Command.Empty>
          {children}
        </Command.List>
        <div className={styles.footer}>
          <span>
            <kbd>↵</kbd> {action}
          </span>
          <span>
            <kbd>esc</kbd> Close
          </span>
        </div>
      </Command>
    </div>
  )
}

/** `text` with the part a query matched in bold. */
export function Highlight({ text, hit }: { text: string; hit: [number, number] | null }) {
  if (!hit) return text
  return (
    <>
      {text.slice(0, hit[0])}
      <b>{text.slice(hit[0], hit[1])}</b>
      {text.slice(hit[1])}
    </>
  )
}
