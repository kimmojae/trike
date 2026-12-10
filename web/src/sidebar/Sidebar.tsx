import type { ReactNode } from 'react'
import { call, type Item } from '../bridge'
import { iconFor } from './icons'
import { Tree } from './Tree'
import styles from './Sidebar.module.css'
import { GitBranch, Plus, X } from 'lucide-react'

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

/** Everything open in the window, Rex-session style, then the picked folder's tree. */
export function Sidebar({ items, selected, tree, panel, onToggle, onOpen, onPin }: {
  items: Item[]
  selected: Item | null
  tree: TreeState | null
  /** Shown in place of the tree: the changed files in changes mode, or ⌘⇧F's search. */
  panel: ReactNode
  onToggle: (path: string) => void
  onOpen: (path: string) => void
  onPin: (path: string) => void
}) {
  return (
    <>
      <div className={styles.header}>
        <span>Open</span>
        {items.length ? (
          <button className={styles.add} title="Open… (⌘O)" onClick={() => call('openPanel')}>
            <Plus size={13} />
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
            onContextMenu={(event) => {
              event.preventDefault()
              call('contextMenu', { path: item.path, kind: 'item' })
            }}
          >
            <span className={styles.itemIcon}>
              <img src={iconFor(item.kind === 'folder' ? '' : nameOf(item.path), item.kind === 'folder')} alt="" />
            </span>
            <span className={styles.itemName}>{nameOf(item.path)}</span>
            {/* The ⌘ key to pick it; hovered, as in Rex, a × to close it in its place. */}
            {i < 9 && <span className={styles.key}>⌘{i + 1}</span>}
            <span
              className={styles.close}
              role="button"
              title="Close"
              onClick={(event) => {
                event.stopPropagation()
                call('closeItem', item.path)
              }}
            >
              <X size={12} />
            </span>
          </button>
        ))}
      </div>

      {selected?.kind === 'folder' && tree && (
        <>
          <div className={styles.divider} />
          {/* The tree's title, as VS Code's explorer and v0 have it, with the branch checked
              out at the right (it follows checkouts made anywhere). ⌘← folds the tree. */}
          <div className={styles.treeHeader} title={selected.path}>
            <span className={styles.treeName}>{nameOf(selected.path)}</span>
            {selected.branch && (
              <span className={styles.branch}>
                <GitBranch size={10} strokeWidth={1.25} />
                <span>{selected.branch}</span>
              </span>
            )}
          </div>
          {panel ?? (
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
