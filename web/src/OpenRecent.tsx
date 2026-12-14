import { useMemo, useState } from 'react'
import { Command } from 'cmdk'
import { call, type Item } from './bridge'
import { iconFor } from './sidebar/icons'
import { nameOf, tilde } from './sidebar/Sidebar'
import styles from './QuickOpen.module.css'
import { Search, X } from 'lucide-react'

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
    <div className={styles.backdrop} onMouseDown={onClose}>
      <Command
        className={styles.palette}
        shouldFilter={false}
        loop
        label="Open Recent"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
      >
        <div className={styles.search}>
          <Search size={15} />
          <Command.Input autoFocus value={query} onValueChange={setQuery} placeholder="Open a recent folder or file" />
        </div>
        <Command.List className={styles.list}>
          <Command.Empty className={styles.empty}>{recents.length ? 'Nothing recent matches.' : 'Nothing opened yet.'}</Command.Empty>
          {shown.map(({ item, hit }) => {
            const name = nameOf(item.path)
            return (
              <Command.Item key={item.path} value={item.path} className={styles.item} onSelect={() => open(item.path)}>
                <img src={iconFor(item.kind === 'folder' ? '' : name, item.kind === 'folder')} alt="" />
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
                <span className={styles.dir}>{tilde(item.path.slice(0, item.path.lastIndexOf('/')) || '/', home)}</span>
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
