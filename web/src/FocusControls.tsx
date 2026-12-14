import { call } from './bridge'
import { SFSymbol } from './SFSymbol'
import styles from './FocusControls.module.css'

/** Focus mode's buttons, which show only while the pointer is in the top right corner, so a
    presented page stays clean: a Markdown file's contents hidden or shown, and light or dark,
    this time only. Esc leaves focus mode. Pages the shell lays a native view on (HTML, Quick
    Look, the browser) cover them, and keep their own corner: ⌥⌘L still switches there. */
export function FocusControls({ light, contents, onContents }: {
  light: boolean
  /** The contents beside a Markdown file are shown (null: the file has none). */
  contents: boolean | null
  onContents: () => void
}) {
  return (
    <div className={styles.corner}>
      <div className={styles.controls}>
        {contents !== null && (
          <button title={contents ? 'Hide Contents' : 'Show Contents'} onClick={onContents}>
            <SFSymbol name="sidebar.right" size={20} />
          </button>
        )}
        <button title={light ? 'Dark (⌥⌘L)' : 'Light (⌥⌘L)'} onClick={() => call('appearance', 'toggle')}>
          <SFSymbol name={light ? 'moon' : 'sun.max'} size={16} />
        </button>
      </div>
    </div>
  )
}
