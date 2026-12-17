import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { call, errorText, on, useBridgeEvent, type Entry, type GitStatus } from '../bridge'
import { inside, nameOf, parentOf } from '../paths'
import { iconFor } from './icons'
import { coalesce } from '../coalesce'
import { dropFolderAt } from '../dropTarget'
import styles from './Tree.module.css'
import { ChevronRight } from 'lucide-react'

type Git = 'modified' | 'added' | 'deleted' | 'ignored' | 'contains'
type Row = { entry: Entry; depth: number; git: Git | null }
/** A name being typed in the tree: of a new file or folder in `folder`, or of `path` renamed. */
type Editing = { kind: 'new'; folder: string; directory: boolean } | { kind: 'rename'; path: string }

const ROW = 24
// The row of a new file or folder while its name is typed.
const NEW = '\0new'
// What a row dragged within the tree carries.
const ROW_TYPE = 'application/x-trike-path'

/** The entries of each of `folders`, read at once. */
const readFolders = (folders: string[]) =>
  Promise.all(folders.map((path) => call<Entry[]>('listFolder', path).then((list) => [path, list ?? []] as const)))

/** The file tree of the folder at `root`. Folders are read when they are first opened. With
    the tree focused, the keys move a cursor through it as in Finder's list: ↑↓ move, → opens a
    folder, ← closes it or goes up, ↵ opens a file in its own tab, space in the preview tab, ⌘⌫
    puts it in the Trash. Its right-click menu and ⌘N make, rename, copy and trash files there; a
    row dragged onto a folder moves there, and files dropped from Finder are copied there. */
export function Tree({ root, expanded, selected, onToggle, onOpen, onPin, onCreated, onMoved, onRemoved }: {
  root: string
  expanded: Set<string>
  selected: string | null
  onToggle: (path: string) => void
  /** A single click: the file opens in the preview tab. */
  onOpen: (path: string) => void
  /** A double click: the file keeps its tab. */
  onPin: (path: string) => void
  onCreated: (path: string, directory: boolean) => void
  onMoved: (from: string, to: string) => void
  onRemoved: (path: string) => void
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
    readFolders(missing).then((lists) => live && setChildren((prev) => new Map([...prev, ...lists])))
    return () => {
      live = false
    }
  }, [root, expanded, children])

  // When files change under the folder, read again the folders they are in and git's view of
  // them. Only the open folders are read; a closed one read before forgets its list, to be read
  // when it opens again.
  const shown = useRef(children)
  shown.current = children
  const open = useRef(expanded)
  open.current = expanded
  const reread = (folders: Iterable<string>) => {
    const read: string[] = []
    const stale: string[] = []
    for (const folder of folders) (folder === root || open.current.has(folder) ? read : stale).push(folder)
    if (stale.length)
      setChildren((prev) => {
        const next = new Map(prev)
        stale.forEach((folder) => next.delete(folder))
        return next
      })
    if (read.length) readFolders(read).then((lists) => setChildren((prev) => new Map([...prev, ...lists])))
  }
  useEffect(() => {
    const readStatus = coalesce(() => call<GitStatus>('gitStatus', root).then((s) => setStatus(s ?? {})))
    readStatus()
    return on('fsChanged', ({ item, paths, all, git }) => {
      if (item !== root) return
      if (git !== false) readStatus()
      if (all) return reread([...shown.current.keys()])
      const folders = new Set<string>()
      for (const path of paths) {
        const parent = parentOf(path)
        if (shown.current.has(parent)) folders.add(parent)
        if (shown.current.has(path)) folders.add(path)
      }
      reread(folders)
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

  const [editing, setEditing] = useState<Editing | null>(null)
  // Why the last edit failed, shown at the tree's foot for a moment.
  const [problem, setProblem] = useState<string | null>(null)
  useEffect(() => {
    if (!problem) return
    const timer = setTimeout(() => setProblem(null), 5000)
    return () => clearTimeout(timer)
  }, [problem])

  const rows = useMemo(() => {
    const out: Row[] = []
    const walk = (dir: string, depth: number, ignored: boolean) => {
      if (editing?.kind === 'new' && editing.folder === dir) {
        out.push({ entry: { name: '', path: NEW, dir: editing.directory }, depth, git: null })
      }
      for (const entry of children.get(dir) ?? []) {
        const own = ignored ? 'ignored' : status[entry.path]
        const git = own ?? (entry.dir && changedFolders.has(entry.path) ? 'contains' : null)
        out.push({ entry, depth, git })
        if (entry.dir && expanded.has(entry.path)) walk(entry.path, depth + 1, own === 'ignored')
      }
    }
    walk(root, 0, false)
    return out
  }, [root, children, expanded, status, changedFolders, editing])

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW,
    overscan: 12,
  })

  // The keys' cursor shows once they are used, not after a click, as :focus-visible does.
  const [keyed, setKeyed] = useState(false)

  // The file shown in view each time it changes, once its folders are read and its row is there.
  const reveal = useRef(selected)
  useEffect(() => {
    reveal.current = selected
  }, [selected])
  useEffect(() => {
    if (!reveal.current) return
    const at = rows.findIndex((r) => r.entry.path === reveal.current)
    if (at < 0) return
    reveal.current = null
    virtualizer.scrollToIndex(at, { align: 'auto' })
  }, [rows, selected])

  // The new row in view as it opens.
  useEffect(() => {
    if (editing?.kind !== 'new') return
    const at = rows.findIndex((r) => r.entry.path === NEW)
    if (at >= 0) virtualizer.scrollToIndex(at)
  }, [editing, rows.length])

  const relist = (folder: string) => readFolders([folder]).then((lists) => setChildren((prev) => new Map([...prev, ...lists])))
  const fail = (error: unknown) => setProblem(errorText(error))
  const done = () => {
    setEditing(null)
    scroller.current?.focus()
  }

  /** The name typed: made or renamed, true once it is. On a problem the name stays to be fixed,
      unless `leaving`. */
  const commit = async (name: string, leaving: boolean): Promise<boolean> => {
    if (!editing) return true
    const unchanged = editing.kind === 'new' ? !name.trim() : !name.trim() || name === nameOf(editing.path)
    if (unchanged) {
      done()
      return true
    }
    try {
      if (editing.kind === 'new') {
        const { folder, directory } = editing
        const path = await call<string>('createEntry', { folder, name, directory })
        relist(folder)
        setCursor(path)
        done()
        onCreated(path, directory)
      } else {
        const { path } = editing
        const to = await call<string>('renameEntry', { path, name })
        relist(parentOf(path))
        setCursor(to)
        done()
        onMoved(path, to)
      }
      return true
    } catch (error) {
      fail(error)
      if (leaving) setEditing(null)
      return false
    }
  }

  // Every folder shown read again, and git's view of them, for a change the watcher missed.
  const refresh = () => {
    call<GitStatus>('gitStatus', root).then((s) => setStatus(s ?? {}))
    reread([...shown.current.keys()])
  }

  // The folder a drag would put things in, shown on its row (or round the tree for the top).
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const dragged = useRef<string | null>(null)
  const inTree = (folder: string | null) => (folder && inside(folder, root) ? folder : null)

  /** `paths` moved (a row dragged here) or copied (files from Finder) into `folder`. */
  const transfer = (paths: string[], folder: string, copy: boolean) => {
    setDropTarget(null)
    call<string[]>(copy ? 'copyEntries' : 'moveEntries', { paths, folder })
      .then((moved) => {
        relist(folder)
        if (!copy) new Set(paths.map(parentOf)).forEach(relist)
        if (folder !== root && !expanded.has(folder)) onToggle(folder)
        if (moved.length) setCursor(moved[moved.length - 1])
        if (!copy) paths.forEach((from, i) => moved[i] && onMoved(from, moved[i]))
      })
      .catch(fail)
  }

  // Files from Finder dragged over the tree, then dropped (App opens those dropped elsewhere).
  useBridgeEvent('dropOver', (p) => setDropTarget(p ? inTree(dropFolderAt(p.x, p.y)) : null))
  useBridgeEvent('dropFiles', ({ paths, x, y }) => {
    const folder = inTree(dropFolderAt(x, y))
    if (folder) transfer(paths, folder, true)
  })

  const isDir = (path: string) => path === root || !!rows.find((r) => r.entry.path === path)?.entry.dir

  // From the right-click menu (a path) or File › New (none: beside the cursor).
  const edit = ({ action, path }: { action: string; path?: string }) => {
    const target = path ?? cursor ?? selected
    if (action === 'refresh') return refresh()
    if (action === 'newFile' || action === 'newFolder') {
      // Without a path, beside what the tree shows picked: the row the keys moved to, else the
      // file open; with neither (or after a click below the rows), the folder itself.
      const target = path ?? (keyed ? cursor : selected)
      const folder = !target || !target.startsWith(root + '/') ? root : isDir(target) ? target : parentOf(target)
      if (folder !== root && !expanded.has(folder)) onToggle(folder)
      setEditing({ kind: 'new', folder, directory: action === 'newFolder' })
    } else if (!target || target === root) {
      return
    } else if (action === 'rename') {
      setCursor(target)
      setEditing({ kind: 'rename', path: target })
    } else if (action === 'duplicate') {
      call<string>('duplicateEntry', target)
        .then((copy) => {
          relist(parentOf(target))
          setCursor(copy)
        })
        .catch(fail)
    } else if (action === 'trash') {
      const at = rows.findIndex((r) => r.entry.path === target)
      call<string | null>('trashEntry', target)
        .then((trashed) => {
          // Null: not trashed after all, the question answered Cancel.
          if (!trashed) return
          relist(parentOf(target))
          // The cursor moves to the row that takes its place.
          const next = rows.slice(at + 1).find((r) => !r.entry.path.startsWith(target + '/')) ?? rows[at - 1]
          setCursor(next?.entry.path ?? null)
          onRemoved(target)
        })
        .catch(fail)
    }
  }
  useBridgeEvent('treeEdit', edit)

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.metaKey && event.key === 'Backspace' && cursor) {
      event.preventDefault()
      edit({ action: 'trash', path: cursor })
      return
    }
    // ⌘Z puts back what ⌘⌫ trashed, as in Finder.
    if (event.metaKey && !event.shiftKey && event.key === 'z') {
      event.preventDefault()
      call<string | null>('untrash')
        .then((path) => {
          if (!path) return
          relist(parentOf(path))
          setCursor(path)
        })
        .catch(fail)
      return
    }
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
        else if (row) go(rows.findIndex((r) => r.entry.path === parentOf(row.entry.path)))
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
      className={[styles.scroller, keyed && styles.keyed, dropTarget === root && styles.dropRoot].filter(Boolean).join(' ')}
      ref={scroller}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        setKeyed(false)
        // A click below the rows picks nothing, so ⌘N makes the new file at the top.
        if (!(event.target as Element).closest('[data-row]')) setCursor(null)
      }}
      data-drop-folder={root}
      // A row dragged within the tree: the folder under the pointer takes it.
      onDragOver={(event) => {
        const from = dragged.current
        if (!from || !event.dataTransfer.types.includes(ROW_TYPE)) return
        const folder = (event.target as Element).closest('[data-drop-folder]')?.getAttribute('data-drop-folder') ?? root
        const fits = folder !== parentOf(from) && folder !== from && !folder.startsWith(from + '/')
        setDropTarget(fits ? folder : null)
        if (!fits) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null)
      }}
      onDrop={(event) => {
        event.preventDefault()
        if (dragged.current && dropTarget) transfer([dragged.current], dropTarget, false)
      }}
      // Below the rows: the folder's own menu, to make something at its top.
      onContextMenu={(event) => {
        if (event.defaultPrevented) return
        event.preventDefault()
        call('contextMenu', { path: root, kind: 'root' })
      }}
    >
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map((item) => {
          const { entry, depth, git } = rows[item.index]
          const open = entry.dir && expanded.has(entry.path)
          const naming = entry.path === NEW || (editing?.kind === 'rename' && editing.path === entry.path)
          return (
            <div
              key={entry.path}
              data-row
              className={[
                styles.row,
                entry.path === selected && styles.selected,
                entry.path === cursor && styles.cursor,
                entry.path === dropTarget && styles.dropInto,
              ]
                .filter(Boolean)
                .join(' ')}
              data-git={git ?? undefined}
              data-dir={entry.dir || undefined}
              data-drop-folder={entry.path === NEW ? undefined : entry.dir ? entry.path : parentOf(entry.path)}
              draggable={!naming}
              onDragStart={(event) => {
                dragged.current = entry.path
                event.dataTransfer.setData(ROW_TYPE, entry.path)
                event.dataTransfer.effectAllowed = 'move'
              }}
              onDragEnd={() => {
                dragged.current = null
                setDropTarget(null)
              }}
              style={{ transform: `translateY(${item.start}px)` }}
              title={entry.path}
              onClick={() => {
                if (naming) return
                setCursor(entry.path)
                entry.dir ? onToggle(entry.path) : onOpen(entry.path)
              }}
              onDoubleClick={() => !naming && !entry.dir && onPin(entry.path)}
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
              {naming ? (
                <NameField initial={entry.name} directory={entry.dir} onCommit={commit} onCancel={done} />
              ) : (
                <span className={styles.name}>{entry.name}</span>
              )}
              <span className={styles.git} />
            </div>
          )
        })}
      </div>
      {problem && (
        <div className={styles.problem} role="alert" onClick={() => setProblem(null)}>
          {problem}
        </div>
      )}
    </div>
  )
}

/** Asks the tree shown for an edit, as File › New and the right-click menu do. */
export const treeEdit = (action: 'newFile' | 'newFolder' | 'refresh') => window.trike.emit('treeEdit', { action })

/** The name of a new or renamed row, typed in place as in Finder: ↵ keeps it, Esc lets it go,
    and clicking away keeps it too. A file's name is picked without its extension. */
function NameField({ initial, directory, onCommit, onCancel }: {
  initial: string
  directory: boolean
  onCommit: (name: string, leaving: boolean) => Promise<boolean>
  onCancel: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  // Set once ↵ or Esc has answered, so the blur that follows doesn't answer again.
  const answered = useRef(false)
  useLayoutEffect(() => {
    const field = input.current
    if (!field) return
    field.focus()
    const dot = initial.lastIndexOf('.')
    field.setSelectionRange(0, !directory && dot > 0 ? dot : initial.length)
  }, [])
  return (
    <input
      ref={input}
      className={styles.field}
      defaultValue={initial}
      spellCheck={false}
      autoCorrect="off"
      autoCapitalize="off"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') {
          event.preventDefault()
          answered.current = true
          onCommit(event.currentTarget.value, false).then((ok) => (answered.current = ok))
        } else if (event.key === 'Escape') {
          event.preventDefault()
          answered.current = true
          onCancel()
        }
      }}
      onBlur={(event) => !answered.current && onCommit(event.currentTarget.value, true)}
    />
  )
}
