import { useState } from 'react'
import { call, type Item } from './bridge'
import { nameOf, tilde } from './sidebar/Sidebar'
import styles from './Empty.module.css'
import { File, Folder } from 'lucide-react'

const RECENTS = 5

const SHORTCUTS: [string, string][] = [
  ['Go to File', '⌘P'],
  ['Commands', '⇧⌘P'],
  ['Open Recent', '⌃R'],
  ['Find in Folder', '⌘⇧F'],
  ['Switch Open Items', '⌘1–9'],
  ['Toggle Sidebar', '⌃⌘S'],
  ['Settings', '⌘,'],
]

/** The logo faded to the theme, atop the card when there is nothing to show. */
export function FadedLogo() {
  return <img className={styles.logo} src="logo.png" alt="" />
}

/** The card of a folder with no file picked, as VS Code's: the logo faded, and the keys to
    get going. */
export function FolderEmpty() {
  return (
    <div className={styles.empty}>
      <div className={styles.watermark}>
        <FadedLogo />
        <dl>
          {SHORTCUTS.map(([action, key]) => (
            <div key={action}>
              <dt>{action}</dt>
              <dd>{key}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

/** Changes mode's card when the working tree is as HEAD has it. */
export function ChangesEmpty({ branch }: { branch: string | null }) {
  return (
    <div className={styles.empty}>
      <div className={styles.watermark}>
        <FadedLogo />
        <p className={styles.title}>No changes</p>
        <p className={styles.detail}>
          Everything matches HEAD{branch && <> on <code>{branch}</code></>}.
        </p>
      </div>
    </div>
  )
}

/** The card when nothing is open: ways to open something, then the recent items. */
export function Empty({ recents, home }: { recents: Omit<Item, 'branch'>[]; home: string }) {
  const [all, setAll] = useState(false)
  const shown = all ? recents : recents.slice(0, RECENTS)

  return (
    <div className={styles.empty}>
      <div className={styles.column}>
        <div className={styles.brand}>
          <img src="app-icon.png" alt="" />
          <h1>Trike</h1>
        </div>

        <div className={styles.actions}>
          <button className={styles.action} onClick={() => call('openPanel', 'folder')}>
            <Folder />
            Open Folder
          </button>
          <button className={styles.action} onClick={() => call('openPanel', 'file')}>
            <File />
            Open File
          </button>
        </div>

        {recents.length > 0 && (
          <section>
            <div className={styles.recentsHeader}>
              <span>Recent</span>
              {recents.length > RECENTS && (
                <button onClick={() => setAll(!all)}>{all ? 'Show less' : `View all (${recents.length})`}</button>
              )}
            </div>
            {shown.map((recent) => (
              <button key={recent.path} className={styles.recent} title={recent.path} onClick={() => call('openFile', recent.path)}>
                <span className={styles.name}>{nameOf(recent.path)}</span>
                <span className={styles.path}>{tilde(recent.path.slice(0, recent.path.lastIndexOf('/')), home)}</span>
              </button>
            ))}
          </section>
        )}
      </div>

      <p className={styles.hint}>
        Drop a file or folder here, or run <code>trike &lt;path&gt;</code> in a terminal.
      </p>
    </div>
  )
}
