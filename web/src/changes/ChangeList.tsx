import { call, type Change } from '../bridge'
import { iconFor } from '../sidebar/icons'
import { nameOf } from '../sidebar/Sidebar'
import styles from './ChangeList.module.css'

/** The changed files in the sidebar, in place of the tree (ChangeRow in the Doop design). */
export function ChangeList({ files, top, selected, onSelect }: {
  files: Change[]
  top: string
  selected: string | null
  onSelect: (path: string) => void
}) {
  if (!files.length) return <p className={styles.none}>No changes</p>

  const added = files.reduce((n, f) => n + f.added, 0)
  const removed = files.reduce((n, f) => n + f.removed, 0)

  return (
    <div className={styles.list}>
      <div className={styles.header}>
        <span>Changes · {files.length}</span>
        <Stat added={added} removed={removed} />
      </div>
      {files.map((file) => {
        const relative = file.path.slice(top.length + 1)
        const dir = relative.includes('/') ? relative.slice(0, relative.lastIndexOf('/')) : ''
        return (
          <button
            key={file.path}
            className={file.path === selected ? `${styles.row} ${styles.selected}` : styles.row}
            data-status={file.status}
            title={relative}
            onClick={() => onSelect(file.path)}
            onContextMenu={(event) => {
              event.preventDefault()
              call('contextMenu', { path: file.path, kind: 'file' })
            }}
          >
            <img className={styles.icon} src={iconFor(nameOf(file.path), false)} alt="" />
            <span className={styles.name}>{nameOf(file.path)}</span>
            <span className={styles.dir}>{dir}</span>
            <Stat added={file.added} removed={file.removed} />
            <span className={styles.letter} />
          </button>
        )
      })}
    </div>
  )
}

export function Stat({ added, removed }: { added: number; removed: number }) {
  return (
    <span className={styles.stat}>
      {added > 0 && <span className={styles.added}>+{added}</span>}
      {removed > 0 && <span className={styles.removed}>−{removed}</span>}
    </span>
  )
}
