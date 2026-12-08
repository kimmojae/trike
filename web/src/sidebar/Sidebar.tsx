import type { ReactNode } from 'react'
import { call, type Item } from '../bridge'
import { iconFor } from './icons'
import { Tree } from './Tree'
import styles from './Sidebar.module.css'

export const nameOf = (path: string) => path.split('/').filter(Boolean).pop() ?? path

/** Where one open folder stands: its open subfolders, its file tabs and the file shown. */
export type TreeState = {
  expanded: Set<string>
  tabs: string[]
  /** The tab a single click opened, which the next single click replaces. */
  preview: string | null
  file: string | null
  /** Files shown lately, newest first, for ⌘P. */
  recent: string[]
}

/** `path` with the home folder as ~. */
export const tilde = (path: string, home: string) => (path.startsWith(home + '/') ? '~' + path.slice(home.length) : path)

const parentOf = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/'

/** Everything open in the window, Rex-session style, then the picked folder's tree. */
export function Sidebar({ items, selected, home, tree, changes, onToggle, onOpen, onPin, onShowFolder }: {
  items: Item[]
  selected: Item | null
  home: string
  tree: TreeState | null
  /** The changed files, shown in place of the tree in changes mode. */
  changes: ReactNode
  onToggle: (path: string) => void
  onOpen: (path: string) => void
  onPin: (path: string) => void
  /** Puts the folder of the open file in its place (⌘⇧O). */
  onShowFolder: (path: string) => void
}) {
  return (
    <>
      <div className={styles.header}>
        <span>Open</span>
        {items.length ? (
          <button className={styles.add} title="Open… (⌘O)" onClick={() => call('openPanel')}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M8 3.5v9M3.5 8h9" />
            </svg>
          </button>
        ) : (
          <span className={styles.none}>None</span>
        )}
      </div>
      <div className={styles.items}>
        {items.map((item, i) => (
          <button
            key={item.path}
            className={item === selected ? `${styles.item} ${styles.on}` : styles.item}
            title={item.path}
            onClick={() => call('select', item.path)}
          >
            <span className={styles.itemIcon}>
              <img src={iconFor(item.kind === 'folder' ? '' : nameOf(item.path), item.kind === 'folder')} alt="" />
              {item.branch && <BranchBadge />}
            </span>
            <span className={styles.itemName}>{nameOf(item.path)}</span>
            {i < 9 && <span className={styles.key}>⌘{i + 1}</span>}
          </button>
        ))}
      </div>

      {selected?.kind === 'file' && (
        <>
          <div className={styles.divider} />
          <div className={styles.section}>This File</div>
          <div className={styles.fileInfo}>
            <div className={styles.filePath}>{tilde(parentOf(selected.path), home)}</div>
            <button className={styles.showFolder} onClick={() => onShowFolder(selected.path)}>
              <img src={iconFor('', true)} alt="" />
              <span className={styles.chipName}>Show Folder “{nameOf(parentOf(selected.path))}”</span>
              <span className={styles.key}>⌘⇧O</span>
            </button>
            <p className={styles.hint}>Opens the folder’s tree here and puts the folder in the list in place of the file.</p>
          </div>
        </>
      )}

      {selected?.kind === 'folder' && tree && (
        <>
          <div className={styles.divider} />
          <div className={styles.chip} title={selected.path}>
            <img src={iconFor('', true)} alt="" />
            <span className={styles.chipName}>{nameOf(selected.path)}</span>
            {selected.branch && (
              <span className={styles.branch}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
                  <circle cx="5" cy="4" r="1.5" />
                  <circle cx="5" cy="12" r="1.5" />
                  <circle cx="11" cy="5" r="1.5" />
                  <path d="M5 5.5v5M11 6.5c0 2.5-6 1.5-6 4" />
                </svg>
                {selected.branch}
              </span>
            )}
          </div>
          {changes ?? (
            <Tree
              key={selected.path}
              root={selected.path}
              expanded={tree.expanded}
              selected={tree.file}
              onToggle={onToggle}
              onOpen={onOpen}
              onPin={onPin}
            />
          )}
        </>
      )}
    </>
  )
}

/** The small branch mark on a repo's folder icon. */
function BranchBadge() {
  return (
    <svg className={styles.badge} viewBox="0 0 10 10">
      <circle cx="5" cy="5" r="5" />
      <path d="M3.5 2.5v5M3.5 6.5c0-1.6 3-1 3-3" fill="none" />
    </svg>
  )
}
