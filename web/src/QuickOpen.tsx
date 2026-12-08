import { useEffect, useMemo, useState } from 'react'
import { Command } from 'cmdk'
import { call } from './bridge'
import { iconFor } from './sidebar/icons'
import { nameOf } from './sidebar/Sidebar'
import styles from './QuickOpen.module.css'

const LIMIT = 50

// The last list of each folder, shown at once while it is read again.
const lists = new Map<string, string[]>()

type Match = { path: string; score: number; hit: [number, number] | null }

/** How well `path` (inside the folder) matches `query`: the name first, then the whole path,
    then its letters in order, as editors rank them. */
function match(path: string, query: string): Match | null {
  const lower = path.toLowerCase()
  const name = nameOf(lower)
  const at = name.indexOf(query)
  if (at >= 0) return { path, score: 3000 - at * 10 - name.length, hit: [at, at + query.length] }
  if (lower.includes(query)) return { path, score: 2000 - lower.length, hit: null }
  let i = 0
  let gaps = 0
  for (let j = 0; j < lower.length && i < query.length; j++) {
    if (lower[j] === query[i]) i++
    else if (i > 0) gaps++
  }
  return i === query.length ? { path, score: 1000 - gaps - lower.length, hit: null } : null
}

/** ⌘P: find a file of the folder by its name and open it. */
export function QuickOpen({ root, recent, onOpen, onClose }: {
  root: string
  /** Files opened lately, newest first, shown before anything is typed. */
  recent: string[]
  onOpen: (path: string) => void
  onClose: () => void
}) {
  const [files, setFiles] = useState(() => lists.get(root) ?? [])
  const [query, setQuery] = useState('')

  useEffect(() => {
    let live = true
    call<string[]>('listFiles', root).then((list) => {
      lists.set(root, list ?? [])
      if (live) setFiles(list ?? [])
    })
    return () => {
      live = false
    }
  }, [root])

  const results = useMemo((): Match[] => {
    const q = query.trim().toLowerCase()
    if (!q) {
      const first = recent.map((path) => path.slice(root.length + 1)).filter((path) => files.includes(path))
      const rest = files.filter((path) => !first.includes(path))
      return [...first, ...rest].slice(0, LIMIT).map((path) => ({ path, score: 0, hit: null }))
    }
    const found: Match[] = []
    for (const path of files) {
      const m = match(path, q)
      if (m) found.push(m)
    }
    return found.sort((a, b) => b.score - a.score).slice(0, LIMIT)
  }, [files, query, recent, root])

  return (
    <div className={styles.backdrop} onMouseDown={onClose}>
      <Command
        className={styles.palette}
        shouldFilter={false}
        loop
        label="Go to File"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
      >
        <div className={styles.search}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" />
          </svg>
          <Command.Input autoFocus value={query} onValueChange={setQuery} placeholder="Go to file" />
          <span className={styles.scope}>in {nameOf(root)}</span>
        </div>
        <Command.List className={styles.list}>
          <Command.Empty className={styles.empty}>No files match.</Command.Empty>
          {results.map(({ path, hit }) => {
            const name = nameOf(path)
            const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
            return (
              <Command.Item key={path} value={path} className={styles.item} onSelect={() => onOpen(`${root}/${path}`)}>
                <img src={iconFor(name, false)} alt="" />
                <span className={styles.name}>
                  {hit ? (
                    <>
                      {name.slice(0, hit[0])}
                      <b>{name.slice(hit[0], hit[1])}</b>
                      {name.slice(hit[1])}
                    </>
                  ) : (
                    name
                  )}
                </span>
                <span className={styles.dir}>{dir}</span>
              </Command.Item>
            )
          })}
        </Command.List>
        <div className={styles.footer}>
          <span>
            <kbd>↵</kbd> Open
          </span>
          <span>
            <kbd>esc</kbd> Close
          </span>
        </div>
      </Command>
    </div>
  )
}
