import { useEffect, useRef, useState } from 'react'
import { CaseSensitive as CaseIcon, ChevronRight, Regex as RegexIcon, WholeWord as WordIcon, X as CloseIcon } from 'lucide-react'
import { call } from '../bridge'
import type { FindQuery } from '../find/FindBar'
import { iconFor } from '../sidebar/icons'
import { nameOf } from '../sidebar/Sidebar'
import styles from './FolderSearch.module.css'

type Line = { line: number; text: string; ranges: [number, number][]; index: number }
type Result = { files: { path: string; lines: Line[] }[]; truncated: boolean; invalid: boolean }

// Searching waits for a pause in typing.
const DELAY_MS = 200

// The query stays while the sidebar shows the tree again.
let lastQuery: FindQuery = { text: '', caseSensitive: false, wholeWord: false, regex: false }

/** ⌘⇧F in the sidebar, in place of the tree: every matching line of the folder's files,
    by file. Picking a line opens the file at that match; ↑↓ in the field move through the
    lines and ↵ opens one. */
export function FolderSearch({ root, focus, onOpen, onClose }: {
  root: string
  /** Changes when ⌘⇧F is pressed again, to bring the caret back to the field. */
  focus: number
  onOpen: (path: string, query: FindQuery, index: number) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState(lastQuery)
  const [result, setResult] = useState<Result | null>(null)
  const [folded, setFolded] = useState<Set<string>>(new Set())
  const [picked, setPicked] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [focus])

  useEffect(() => {
    lastQuery = query
    if (!query.text) return setResult(null)
    let live = true
    const timer = setTimeout(
      () =>
        call<Result | null>('searchFolder', { folder: root, ...query }).then((next) => {
          if (live && next) {
            setResult(next)
            setFolded(new Set())
          }
        }),
      DELAY_MS,
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [root, query])

  const update = (patch: Partial<FindQuery>) => setQuery((q) => ({ ...q, ...patch }))

  // The lines shown, in order, for the keys.
  const lines = (result?.files ?? []).flatMap(({ path, lines }) =>
    folded.has(path) ? [] : lines.map((line) => ({ path, line, id: `${path}:${line.line}` })),
  )
  const openLine = (at: (typeof lines)[number]) => {
    setPicked(at.id)
    onOpen(at.path, query, at.line.index)
  }
  const step = (by: number) => {
    if (!lines.length) return
    const at = lines.findIndex((l) => l.id === picked)
    const next = lines[at < 0 ? (by > 0 ? 0 : lines.length - 1) : Math.min(lines.length - 1, Math.max(0, at + by))]
    setPicked(next.id)
    list.current?.querySelector(`[data-id="${CSS.escape(next.id)}"]`)?.scrollIntoView({ block: 'nearest' })
  }

  const toggle = (name: 'caseSensitive' | 'wholeWord' | 'regex', title: string, Icon: typeof CaseIcon) => (
    <button
      className={query[name] ? styles.on : undefined}
      title={title}
      aria-pressed={query[name]}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => update({ [name]: !query[name] })}
    >
      <Icon />
    </button>
  )

  const matches = result?.files.reduce((n, f) => n + f.lines.reduce((m, l) => m + l.ranges.length, 0), 0) ?? 0
  const summary = !query.text || !result
    ? ''
    : result.invalid
      ? 'Invalid pattern'
      : matches === 0
        ? 'No results'
        : `${matches}${result.truncated ? '+' : ''} ${matches === 1 ? 'result' : 'results'} in ${result.files.length} ${result.files.length === 1 ? 'file' : 'files'}`

  return (
    <div className={styles.search}>
      <div className={styles.field}>
        <input
          ref={input}
          placeholder="Search"
          value={query.text}
          spellCheck={false}
          onChange={(e) => update({ text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
            else if (e.key === 'ArrowDown') step(1)
            else if (e.key === 'ArrowUp') step(-1)
            else if (e.key === 'Enter') {
              const at = lines.find((l) => l.id === picked) ?? lines[0]
              if (at) openLine(at)
            } else return
            e.preventDefault()
          }}
        />
        {toggle('caseSensitive', 'Match Case', CaseIcon)}
        {toggle('wholeWord', 'Match Whole Word', WordIcon)}
        {toggle('regex', 'Use Regular Expression', RegexIcon)}
      </div>
      <div className={styles.summary}>
        <span>{summary}</span>
        <button title="Close Search (Esc)" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className={styles.results} ref={list}>
        {result?.files.map(({ path, lines }) => {
          const relative = path.slice(root.length + 1)
          const dir = relative.includes('/') ? relative.slice(0, relative.lastIndexOf('/')) : ''
          const open = !folded.has(path)
          return (
            <div key={path}>
              <button
                className={styles.file}
                title={relative}
                onClick={() =>
                  setFolded((all) => {
                    const next = new Set(all)
                    if (!next.delete(path)) next.add(path)
                    return next
                  })
                }
                onContextMenu={(event) => {
                  event.preventDefault()
                  call('contextMenu', { path, kind: 'file' })
                }}
              >
                <ChevronRight className={open ? `${styles.chevron} ${styles.open}` : styles.chevron} />
                <img className={styles.icon} src={iconFor(nameOf(path), false)} alt="" />
                <span className={styles.name}>{nameOf(path)}</span>
                <span className={styles.dir}>{dir}</span>
                <span className={styles.count}>{lines.reduce((n, l) => n + l.ranges.length, 0)}</span>
              </button>
              {open &&
                lines.map((line) => {
                  const id = `${path}:${line.line}`
                  return (
                    <button
                      key={line.line}
                      data-id={id}
                      className={picked === id ? `${styles.line} ${styles.picked}` : styles.line}
                      title={`Line ${line.line}`}
                      onClick={() => openLine({ path, line, id })}
                    >
                      <Marked text={line.text} ranges={line.ranges} />
                    </button>
                  )
                })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Marked({ text, ranges }: { text: string; ranges: [number, number][] }) {
  const parts = []
  let at = 0
  for (const [start, end] of ranges) {
    if (start > at) parts.push(text.slice(at, start))
    parts.push(<mark key={start}>{text.slice(start, end)}</mark>)
    at = end
  }
  parts.push(text.slice(at))
  return <span className={styles.text}>{parts}</span>
}
