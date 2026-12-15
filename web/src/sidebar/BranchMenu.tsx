import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { call, type BranchList } from '../bridge'
import { tilde } from './Sidebar'
import styles from './BranchMenu.module.css'
import { Check, Search } from 'lucide-react'

type Row = { kind: 'branch'; name: string } | { kind: 'worktree'; name: string; path: string }

// The narrowest the menu gets under a narrow sidebar's row.
const MIN_WIDTH = 240
// Past this many branches the menu opens with a field to filter them.
const FILTER_FROM = 8

/** An open repo's branches under its row, as a select: a local branch is checked out
    in the folder (`git switch`), another worktree of the repo takes the item's place. With many
    branches a field filters them; ↑↓ and ↵ pick; Esc or a click outside closes it. */
export function BranchMenu({ path, anchor, home, onClose }: {
  path: string
  anchor: DOMRect
  home: string
  onClose: () => void
}) {
  const [list, setList] = useState<BranchList | null>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    call<BranchList | null>('branches', path).then(setList)
  }, [path])

  const rows = useMemo(() => {
    if (!list) return []
    const q = query.trim().toLowerCase()
    const all: Row[] = [
      ...list.local.map((name) => ({ kind: 'branch' as const, name })),
      ...list.worktrees.map((w) => ({ kind: 'worktree' as const, name: w.branch ?? w.path.split('/').pop()!, path: w.path })),
    ]
    return q ? all.filter((r) => r.name.toLowerCase().includes(q)) : all
  }, [list, query])
  useEffect(() => setActive(0), [query])

  // Under the row and as wide, kept inside the window.
  const width = Math.max(anchor.width, MIN_WIDTH)
  const [left, setLeft] = useState(anchor.left)
  useLayoutEffect(() => setLeft(Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8))), [anchor, width])
  const filtering = !!list && list.local.length + list.worktrees.length >= FILTER_FROM
  // Without the field, the menu takes the keys itself.
  useEffect(() => {
    if (list && !filtering) box.current?.focus()
  }, [list, filtering])

  const pick = (row: Row | undefined) => {
    if (!row || busy) return
    if (row.kind === 'worktree') {
      call('openWorktree', { from: path, to: row.path })
      return onClose()
    }
    if (row.name === list?.current) return onClose()
    setBusy(true)
    setProblem(null)
    call('switchBranch', { path, branch: row.name })
      .then(onClose)
      .catch((error) => setProblem(error instanceof Error ? error.message : String(error)))
      .finally(() => setBusy(false))
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') setActive((i) => Math.min(i + 1, rows.length - 1))
    else if (event.key === 'ArrowUp') setActive((i) => Math.max(i - 1, 0))
    else if (event.key === 'Enter') pick(rows[active])
    else if (event.key === 'Escape') onClose()
    else return
    event.preventDefault()
  }

  const branches = rows.filter((r) => r.kind === 'branch')
  const worktrees = rows.filter((r) => r.kind === 'worktree')
  const item = (row: Row) => {
    const index = rows.indexOf(row)
    const current = row.kind === 'branch' && row.name === list?.current
    return (
      <div
        key={row.kind + row.name}
        className={index === active ? `${styles.row} ${styles.active}` : styles.row}
        onPointerEnter={() => setActive(index)}
        onClick={() => pick(row)}
      >
        <span className={styles.check}>{current && <Check size={12} strokeWidth={2.4} />}</span>
        <span className={styles.text}>
          <span className={styles.name}>{row.name}</span>
          {row.kind === 'worktree' && <span className={styles.path}>{tilde(row.path, home)}</span>}
        </span>
      </div>
    )
  }

  const outside = (event: React.PointerEvent) => event.target === event.currentTarget && onClose()
  // Shown once the branches are read, so it opens at its size instead of growing into it.
  if (!list) return <div className={styles.backdrop} onPointerDown={outside} />

  return (
    <div className={styles.backdrop} onPointerDown={outside}>
      <div ref={box} className={styles.menu} style={{ top: anchor.bottom + 4, left, width }} tabIndex={-1} onKeyDown={onKeyDown}>
        {filtering && (
          <label className={styles.search}>
            <Search size={12} />
            <input autoFocus value={query} placeholder="Filter branches" spellCheck={false} onChange={(e) => setQuery(e.target.value)} />
          </label>
        )}
        <div className={styles.list}>
          {branches.length > 0 && (
            <>
              <div className={styles.heading}>Branches</div>
              {branches.map(item)}
            </>
          )}
          {worktrees.length > 0 && (
            <>
              {branches.length > 0 && <div className={styles.divider} />}
              <div className={styles.heading}>Worktrees</div>
              {worktrees.map(item)}
            </>
          )}
          {!rows.length && <div className={styles.empty}>No branch matches.</div>}
        </div>
        {problem && <div className={styles.problem}>{problem}</div>}
      </div>
    </div>
  )
}
