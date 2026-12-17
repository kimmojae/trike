import { useMemo, useState } from 'react'
import { Command } from 'cmdk'
import { call, type Item } from './bridge'
import { iconFor } from './sidebar/icons'
import { nameOf, parentOf, tilde } from './paths'
import { Highlight, Palette } from './Palette'
import styles from './Palette.module.css'
import { X } from 'lucide-react'

type Recent = Omit<Item, 'branch'>

/** ⌃R: the folders and files opened lately, newest first, as VS Code's Open Recent. Typing
    filters them by name, then by path; ↵ opens one, and its × takes it off the list. */
export function OpenRecent({ recents, home, onClose }: { recents: Recent[]; home: string; onClose: () => void }) {
  const [query, setQuery] = useState('')

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return recents.map((item) => ({ item, hit: null as [number, number] | null }))
    return recents
      .map((item) => {
        const name = nameOf(item.path).toLowerCase()
        const at = name.indexOf(q)
        if (at >= 0) return { item, score: 2 - at / 1000, hit: [at, at + q.length] as [number, number] }
        return item.path.toLowerCase().includes(q) ? { item, score: 1, hit: null } : null
      })
      .filter((r) => r !== null)
      .sort((a, b) => b.score - a.score)
  }, [recents, query])

  const open = (path: string) => {
    onClose()
    call('openPaths', [path])
  }

  return (
    <Palette
      label="Open Recent"
      query={query}
      onQuery={setQuery}
      placeholder="Open a recent folder or file"
      empty={recents.length ? 'Nothing recent matches.' : 'Nothing opened yet.'}
      action="Open"
      onClose={onClose}
    >
      {shown.map(({ item, hit }) => {
        const name = nameOf(item.path)
        return (
          <Command.Item key={item.path} value={item.path} className={styles.item} onSelect={() => open(item.path)}>
            <img src={iconFor(item.kind === 'folder' ? '' : name, item.kind === 'folder')} alt="" />
            <span className={styles.name}>
              <Highlight text={name} hit={hit} />
            </span>
            <span className={styles.dir}>{tilde(parentOf(item.path) || '/', home)}</span>
            <span
              className={styles.remove}
              role="button"
              title="Remove from Recent"
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation()
                call('removeRecent', item.path)
              }}
            >
              <X size={13} />
            </span>
          </Command.Item>
        )
      })}
    </Palette>
  )
}
