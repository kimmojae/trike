import { useEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { call, on, type Entry, type GitStatus } from '../bridge'
import { iconFor } from './icons'
import styles from './Tree.module.css'
import { ChevronRight } from 'lucide-react'

type Git = 'modified' | 'added' | 'deleted' | 'ignored' | 'contains'
type Row = { entry: Entry; depth: number; git: Git | null }

const ROW = 24

/** The file tree of the folder at `root`. Folders are read when they are first opened. With
    the tree focused, the keys move a cursor through it as in Finder's list: ↑↓ move, → opens a
    folder, ← closes it or goes up, ↵ opens a file in its own tab, space in the preview tab. */
export function Tree({ root, expanded, selected, onToggle, onOpen, onPin }: {
  root: string
  expanded: Set<string>
  selected: string | null
  onToggle: (path: string) => void
  /** A single click: the file opens in the preview tab. */
  onOpen: (path: string) => void
  /** A double click: the file keeps its tab. */
  onPin: (path: string) => void
}) {
  const [children, setChildren] = useState(() => new Map<string, Entry[]>())
  const [status, setStatus] = useState<GitStatus>({})
  const scroller = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState(selected)
  useEffect(() => setCursor(selected), [selected])

  // Read the folders that are open but not read yet.
  useEffect(() => {
    const missing = [root, ...expanded].filter((path) => !children.has(path))
    if (!missing.length) return
    let live = true
    Promise.all(missing.map((path) => call<Entry[]>('listFolder', path).then((list) => [path, list ?? []] as const)))
      .then((lists) => live && setChildren((prev) => new Map([...prev, ...lists])))
    return () => {
      live = false
    }
  }, [root, expanded, children])

  // When files change under the folder, read again the folders they are in (those shown)
  // and git's view of them.
  const shown = useRef(children)
  shown.current = children
  useEffect(() => {
    const readStatus = () => call<GitStatus>('gitStatus', root).then((s) => setStatus(s ?? {}))
    readStatus()
    return on('fsChanged', ({ item, paths }) => {
      if (item !== root) return
      readStatus()
      const folders = new Set<string>()
      for (const path of paths) {
        const parent = path.slice(0, path.lastIndexOf('/'))
        if (shown.current.has(parent)) folders.add(parent)
        if (shown.current.has(path)) folders.add(path)
      }
      if (!folders.size) return
      Promise.all([...folders].map((path) => call<Entry[]>('listFolder', path).then((list) => [path, list ?? []] as const)))
        .then((lists) => setChildren((prev) => new Map([...prev, ...lists])))
    })
  }, [root])

  // Folders holding a changed file, so a closed folder still shows that something changed.
  const changedFolders = useMemo(() => {
    const set = new Set<string>()
    for (const [path, state] of Object.entries(status)) {
      if (state === 'ignored') continue
      for (let i = path.lastIndexOf('/'); i > 0; i = path.lastIndexOf('/', i - 1)) set.add(path.slice(0, i))
    }
    return set
  }, [status])

  const rows = useMemo(() => {
    const out: Row[] = []
    const walk = (dir: string, depth: number, ignored: boolean) => {
      for (const entry of children.get(dir) ?? []) {
        const own = ignored ? 'ignored' : status[entry.path]
        const git = own ?? (entry.dir && changedFolders.has(entry.path) ? 'contains' : null)
        out.push({ entry, depth, git })
        if (entry.dir && expanded.has(entry.path)) walk(entry.path, depth + 1, own === 'ignored')
      }
    }
    walk(root, 0, false)
    return out
  }, [root, children, expanded, status, changedFolders])

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW,
    overscan: 12,
  })

  // The keys' cursor shows once they are used, not after a click, as :focus-visible does.
  const [keyed, setKeyed] = useState(false)

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.metaKey || event.altKey || event.ctrlKey) return
    setKeyed(true)
    const at = rows.findIndex((r) => r.entry.path === cursor)
    const row = rows[at]
    const go = (index: number) => {
      if (index < 0 || index >= rows.length) return
      setCursor(rows[index].entry.path)
      virtualizer.scrollToIndex(index)
    }
    const open = row?.entry.dir && expanded.has(row.entry.path)
    switch (event.key) {
      case 'ArrowDown':
        go(at + 1)
        break
      case 'ArrowUp':
        go(at < 0 ? 0 : at - 1)
        break
      case 'ArrowRight':
        if (row?.entry.dir) open ? go(at + 1) : onToggle(row.entry.path)
        break
      case 'ArrowLeft':
        if (open) onToggle(row.entry.path)
        else if (row) go(rows.findIndex((r) => r.entry.path === row.entry.path.slice(0, row.entry.path.lastIndexOf('/'))))
        break
      case 'Enter':
        if (row) row.entry.dir ? onToggle(row.entry.path) : onPin(row.entry.path)
        break
      case ' ':
        if (row && !row.entry.dir) onOpen(row.entry.path)
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <div
      className={keyed ? `${styles.scroller} ${styles.keyed}` : styles.scroller}
      ref={scroller}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={() => setKeyed(false)}
    >
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map((item) => {
          const { entry, depth, git } = rows[item.index]
          const open = entry.dir && expanded.has(entry.path)
          return (
            <div
              key={entry.path}
              className={[styles.row, entry.path === selected && styles.selected, entry.path === cursor && styles.cursor]
                .filter(Boolean)
                .join(' ')}
              data-git={git ?? undefined}
              data-dir={entry.dir || undefined}
              style={{ transform: `translateY(${item.start}px)` }}
              title={entry.path}
              onClick={() => {
                setCursor(entry.path)
                entry.dir ? onToggle(entry.path) : onOpen(entry.path)
              }}
              onDoubleClick={() => !entry.dir && onPin(entry.path)}
              onContextMenu={(event) => {
                event.preventDefault()
                call('contextMenu', { path: entry.path, kind: entry.dir ? 'folder' : 'file' })
              }}
            >
              <span style={{ width: depth * 16, flex: 'none' }} />
              <span className={entry.dir ? styles.chevron : `${styles.chevron} ${styles.hidden}`}>
                <ChevronRight size={12} className={open ? styles.open : undefined} />
              </span>
              <img className={styles.icon} src={iconFor(entry.name, entry.dir)} alt="" />
              <span className={styles.name}>{entry.name}</span>
              <span className={styles.git} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
