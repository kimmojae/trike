import { useEffect, useMemo, useState } from 'react'
import { Command } from 'cmdk'
import { call, type MenuCommand } from './bridge'
import { iconFor } from './sidebar/icons'
import { nameOf, parentOf } from './paths'
import { Highlight, Palette } from './Palette'
import styles from './Palette.module.css'

const LIMIT = 50

// The last list of the folders searched lately, shown at once while it is read again.
const lists = new Map<string, string[]>()
const LISTS_KEPT = 3
// The menu's commands as last read, shown while they're read again: Settings can turn some on.
let menuCommands: MenuCommand[] = []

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

/** ⌘P: find a file of the folder by its name and open it. Typed after `>` (⇧⌘P), or with no
    folder shown, it finds a command of the menu instead, as in VS Code. */
export function QuickOpen({ root, recent, commands, onOpen, onRun, onClose }: {
  root: string | null
  /** Files opened lately, newest first, shown before anything is typed. */
  recent: string[]
  /** Opened with ⇧⌘P: the field starts with `>`. */
  commands: boolean
  onOpen: (path: string) => void
  onRun: (id: string) => void
  onClose: () => void
}) {
  const [files, setFiles] = useState(() => (root && lists.get(root)) || [])
  const [query, setQuery] = useState(commands ? '> ' : '')
  const [menu, setMenu] = useState(menuCommands)
  const inCommands = !root || query.startsWith('>')

  useEffect(() => {
    if (!root) return
    let live = true
    call<string[]>('listFiles', root).then((list) => {
      lists.delete(root)
      lists.set(root, list ?? [])
      if (lists.size > LISTS_KEPT) lists.delete(lists.keys().next().value!)
      if (live) setFiles(list ?? [])
    })
    return () => {
      live = false
    }
  }, [root])

  useEffect(() => {
    call<MenuCommand[]>('commands').then((list) => setMenu((menuCommands = list ?? [])))
  }, [])

  const found = useMemo(() => {
    const q = query.replace(/^>/, '').trim().toLowerCase()
    if (!q) return menu.map((command) => ({ command, hit: null }))
    return menu
      .map((command) => ({ command, m: match(command.title, q) }))
      .filter((r): r is { command: MenuCommand; m: Match } => r.m !== null)
      .sort((a, b) => b.m.score - a.m.score)
      .map(({ command, m }) => ({ command, hit: m.hit }))
  }, [menu, query])

  const results = useMemo((): Match[] => {
    const q = query.trim().toLowerCase()
    if (!root) return []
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
    <Palette
      label={inCommands ? 'Commands' : 'Go to File'}
      query={query}
      onQuery={setQuery}
      placeholder={root ? 'Go to file, or > for commands' : 'Run a command'}
      scope={root && !inCommands && <span className={styles.scope}>in {nameOf(root)}</span>}
      empty={inCommands ? 'No commands match.' : 'No files match.'}
      action={inCommands ? 'Run' : 'Open'}
      onClose={onClose}
    >
      {inCommands && found.map(({ command, hit }) => (
        <Command.Item key={command.id} value={command.id} className={styles.item} onSelect={() => onRun(command.id)}>
          <span className={styles.name}>
            <Highlight text={command.title} hit={hit} />
          </span>
          <span className={styles.dir}>{command.menu}</span>
          {command.key && <kbd className={styles.key}>{command.key}</kbd>}
        </Command.Item>
      ))}
      {!inCommands && results.map(({ path, hit }) => {
        const name = nameOf(path)
        return (
          <Command.Item key={path} value={path} className={styles.item} onSelect={() => onOpen(`${root}/${path}`)}>
            <img src={iconFor(name, false)} alt="" />
            <span className={styles.name}>
              <Highlight text={name} hit={hit} />
            </span>
            <span className={styles.dir}>{parentOf(path)}</span>
          </Command.Item>
        )
      })}
    </Palette>
  )
}
