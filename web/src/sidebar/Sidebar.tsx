import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { call, type Item } from '../bridge'
import { iconFor } from './icons'
import { Tree, treeEdit } from './Tree'
import { BranchMenu } from './BranchMenu'
import styles from './Sidebar.module.css'
import { ChevronsDownUp, FilePlus, FolderPlus, GitBranch, RotateCw } from 'lucide-react'

// An open item dragged within the list, set apart from a tree row or a file from Finder.
const ITEM_TYPE = 'application/x-trike-item'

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
export function Sidebar({ items, allItems, selected, home, tree, panel, onToggle, onCollapse, onOpen, onPin, onCreated, onMoved, onRemoved }: {
  /** The items shown: all of them, or the work folder's alone. */
  items: Item[]
  /** All the items, for where a dragged one lands among them. */
  allItems: Item[]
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
  // An item dragged to another place: which one, and the gap it would land in (0 is above the
  // first item).
  const dragged = useRef<string | null>(null)
  const [gap, setGap] = useState<number | null>(null)
  // The picked item scrolled into view when the list is longer than its room (⌘1–9, a folder
  // opened from elsewhere).
  const list = useRef<HTMLDivElement>(null)
  // The list alone scrolls: scrollIntoView would scroll the sidebar too, sideways to a space
  // sliding in from the right.
  useEffect(() => {
    const el = list.current
    const row = el?.children[selected ? items.indexOf(selected) : -1] as HTMLElement | undefined
    if (!el || !row) return
    const r = row.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    if (r.top < box.top) el.scrollTop -= box.top - r.top
    else if (r.bottom > box.top + el.clientHeight) el.scrollTop += r.bottom - box.top - el.clientHeight
  }, [selected, items])
  // The gap nearest the pointer: before the first item whose middle is below it.
  const gapAt = (event: DragEvent) => {
    const rows = [...event.currentTarget.children]
    const at = rows.findIndex((row) => {
      const r = row.getBoundingClientRect()
      return event.clientY < r.top + r.height / 2
    })
    return at < 0 ? rows.length : at
  }
  const from = dragged.current ? items.findIndex((i) => i.path === dragged.current) : -1
  // Dropping beside itself leaves the list as it is, so that gap isn't marked.
  const shown = gap !== null && gap !== from && gap !== from + 1 ? gap : null
  return (
    <>
      <div
        ref={list}
        className={styles.items}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes(ITEM_TYPE)) return
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
          setGap(gapAt(event))
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setGap(null)
        }}
        onDrop={(event) => {
          const path = event.dataTransfer.getData(ITEM_TYPE)
          if (!path) return
          event.preventDefault()
          // A gap of the items shown, as a place among all of them.
          const at = gapAt(event)
          const index = at < items.length ? allItems.indexOf(items[at]) : allItems.indexOf(items[items.length - 1]) + 1
          call('moveItem', { path, index })
          dragged.current = null
          setGap(null)
        }}
      >
        {items.map((item, index) => (
          <button
            key={item.path}
            className={[
              styles.item,
              item === selected && styles.on,
              shown === index && styles.dropBefore,
              shown === index + 1 && index === items.length - 1 && styles.dropAfter,
            ]
              .filter(Boolean)
              .join(' ')}
            title={item.path}
            draggable
            onDragStart={(event) => {
              dragged.current = item.path
              event.dataTransfer.setData(ITEM_TYPE, item.path)
              event.dataTransfer.effectAllowed = 'move'
            }}
            onDragEnd={() => {
              dragged.current = null
              setGap(null)
            }}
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
                  title={`Switch Branch: ${item.branch}`}
                  onClick={(event) => {
                    event.stopPropagation()
                    // Under the whole row, as wide as it.
                    const row = event.currentTarget.closest('button') ?? event.currentTarget
                    setMenu({ path: item.path, anchor: row.getBoundingClientRect() })
                  }}
                >
                  <GitBranch size={11} strokeWidth={1.5} />
                  <BranchName name={item.branch} />
                </span>
              ) : (
                <span className={`${styles.branch} ${styles.quiet}`} title={item.branch}>
                  <GitBranch size={11} strokeWidth={1.5} />
                  <BranchName name={item.branch} />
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

/** A branch's name with its middle cut, as git apps show a long one: what it is (feat/) and
    which one (the last part) stay, `feat/…/ocr-mcp-tools`; the tooltip has it whole. */
function BranchName({ name }: { name: string }) {
  const parts = name.split('/')
  if (parts.length < 2) return <span className={styles.branchName}>{name}</span>
  const first = parts.length > 2 ? `${parts[0]}/…/` : `${parts[0]}/`
  return (
    <span className={styles.branchName}>
      <span className={styles.branchFirst}>{first}</span>
      <span>{parts[parts.length - 1]}</span>
    </span>
  )
}
