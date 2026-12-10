import { Moon, Sun } from 'lucide-react'
import { call } from './bridge'
import styles from './FocusControls.module.css'

/** Focus mode's button for light or dark, this time only, which shows only while the pointer
    is in the top right corner, so a presented page stays clean. Esc leaves focus mode. */
export function FocusControls({ light }: { light: boolean }) {
  return (
    <div className={styles.corner}>
      <div className={styles.controls}>
        <button title={light ? 'Dark (⌥⌘L)' : 'Light (⌥⌘L)'} onClick={() => call('appearance', 'toggle')}>
          {light ? <Moon /> : <Sun />}
        </button>
      </div>
    </div>
  )
}
