import { useState, type ReactNode } from 'react'
import { call, type Item } from '../bridge'
import { iconFor } from './icons'
import { Tree, treeEdit } from './Tree'
import { BranchMenu } from './BranchMenu'
import styles from './Sidebar.module.css'
import { ChevronsDownUp, FilePlus, FolderPlus, GitBranch, RotateCw } from 'lucide-react'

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
export function Sidebar({ items, selected, home, tree, panel, onToggle, onCollapse, onOpen, onPin, onCreated, onMoved, onRemoved }: {
  items: Item[]
  home: string
  selected: Item | null
  tree: TreeState | null
  /** Shown in place of the tree: the changed files in changes mode, or ⌘⇧F's search. */
  panel: ReactNode
  onToggle: (path: string) => void
  /** Every folder of the tree closed. */
  onCollapse: () => void
  onOpen: (path: string) => void
  onPin: (path: string) => void
  onCreated: (path: string, directory: boolean) => void
  onMoved: (from: string, to: string) => void
  onRemoved: (path: string) => void
}) {
  // The branch menu open under an item's branch label.
  const [menu, setMenu] = useState<{ path: string; anchor: DOMRect } | null>(null)
  return (
    <>
      <div className={styles.items}>
        {items.map((item) => (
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
            {/* A repo's branch (it follows checkouts made anywhere). The picked item's opens its
                branch menu; another's is only shown, and a click picks the item. ⌘1–9 pick the
                items, unlabelled; the right-click menu closes one. */}
            {item.branch &&
              (item === selected ? (
                <span
                  className={menu?.path === item.path ? `${styles.branch} ${styles.open}` : styles.branch}
                  role="button"
                  title="Switch Branch"
                  onClick={(event) => {
                    event.stopPropagation()
                    // Under the whole row, as wide as it.
                    const row = event.currentTarget.closest('button') ?? event.currentTarget
                    setMenu({ path: item.path, anchor: row.getBoundingClientRect() })
                  }}
                >
                  <GitBranch size={11} strokeWidth={1.5} />
                  <span>{item.branch}</span>
                </span>
              ) : (
                <span className={`${styles.branch} ${styles.quiet}`}>
                  <GitBranch size={11} strokeWidth={1.5} />
                  <span>{item.branch}</span>
                </span>
              ))}
          </button>
        ))}
      </div>

      {menu && <BranchMenu path={menu.path} anchor={menu.anchor} home={home} onClose={() => setMenu(null)} />}

      {selected?.kind === 'folder' && tree && (
        <>
          <div className={styles.divider} />
          {/* The tree's title, as VS Code's explorer has it, with its buttons at the right while
              the sidebar is hovered: a new file or folder, read again, fold every folder. */}
          <div className={styles.treeHeader}>
            <span className={styles.treeName} title={selected.path}>{nameOf(selected.path)}</span>
            {!panel && (
              <span className={styles.treeActions}>
                <button title="New File (⌘N)" onClick={() => treeEdit('newFile')}>
                  <FilePlus size={14} />
                </button>
                <button title="New Folder (⇧⌘N)" onClick={() => treeEdit('newFolder')}>
                  <FolderPlus size={14} />
                </button>
                <button title="Refresh" onClick={() => treeEdit('refresh')}>
                  <RotateCw size={13} />
                </button>
                <button title="Collapse Folders (⌘←)" onClick={onCollapse}>
                  <ChevronsDownUp size={14} />
                </button>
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
              onCreated={onCreated}
              onMoved={onMoved}
              onRemoved={onRemoved}
            />
          )}
        </>
      )}
    </>
  )
}
