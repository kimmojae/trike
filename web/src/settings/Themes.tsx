import { call, type Settings as State, type Theme } from '../bridge'
import { Group } from './controls'
import styles from './Settings.module.css'

export function Themes({ state }: { state: State }) {
  return (
    <>
      <Appearance state={state} />
      <ThemeGroup appearance="light" state={state} />
      <ThemeGroup appearance="dark" state={state} />
    </>
  )
}

/** Auto, Light or Dark, as Rex's Color scheme: each drawn as a small window in the theme it
    would show, Auto as the light one cut across by the dark. */
function Appearance({ state }: { state: State }) {
  const themeFor = (appearance: 'light' | 'dark') => {
    const id = state.chosen[appearance] ?? state.rex[appearance]
    return state.themes.find((t) => t.id === id) ?? state.themes.find((t) => t.appearance === appearance)
  }
  const light = themeFor('light')
  const dark = themeFor('dark')
  const modes = [
    { id: 'auto', label: 'Auto', detail: 'Follows macOS' },
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
  ] as const

  return (
    <Group title="Appearance">
      <div className={styles.schemes}>
        {modes.map((m) => (
          <button
            key={m.id}
            className={state.appearance === m.id ? `${styles.card} ${styles.on}` : styles.card}
            title={'detail' in m ? `${m.label}: ${m.detail}` : m.label}
            onClick={() => call('setAppearance', m.id)}
          >
            <span className={`${styles.preview} ${styles.scheme}`}>
              {m.id !== 'dark' && light && <MiniWindow theme={light} />}
              {m.id !== 'light' && dark && <MiniWindow theme={dark} cut={m.id === 'auto'} />}
            </span>
            <span className={styles.label}>{m.label}</span>
          </button>
        ))}
      </div>
    </Group>
  )
}

/** A window in small in `theme`'s colours: its traffic lights, sidebar and pane. `cut` keeps
    only the part right of a slanted line, laid over another for Auto. */
function MiniWindow({ theme, cut }: { theme: Theme; cut?: boolean }) {
  const css = theme.css
  return (
    <span className={cut ? `${styles.mini} ${styles.cut}` : styles.mini} style={{ background: color(css['--super-bg']) }}>
      <span className={styles.miniWindow} style={{ background: color(css['--super-sidebar']), borderColor: color(css['--super-border']) }}>
        <span className={styles.miniLights}>
          {[1, 3, 2].map((i) => (
            <span key={i} style={{ background: color(css[`--super-tt-${i}`]) }} />
          ))}
        </span>
        <span className={styles.miniPane} style={{ background: color(css['--super-pane']), borderColor: color(css['--super-border']) }} />
      </span>
    </span>
  )
}

function ThemeGroup({ appearance, state }: { appearance: 'light' | 'dark'; state: State }) {
  const themes = state.themes.filter((t) => t.appearance === appearance)
  const chosen = state.chosen[appearance]
  const rex = themes.find((t) => t.id === state.rex[appearance]) ?? themes[0]
  const active = state.dark === (appearance === 'dark')
  const pick = (id: string | null) => call('setTheme', { appearance, id })

  return (
    <Group
      title={
        <>
          {appearance === 'light' ? 'Light Mode' : 'Dark Mode'}
          {active && <span className={styles.muted}> — Active</span>}
        </>
      }
    >
      <div className={styles.themes}>
        <div className={styles.shelf}>
          <span className={styles.shelfTitle}>Default</span>
          {rex && <Card theme={rex} label="Follow Rex" detail={rex.name} on={chosen === null} onPick={() => pick(null)} />}
        </div>
        <span className={styles.divider} />
        <div className={styles.shelf}>
          <span className={styles.shelfTitle}>Built-in</span>
          <div className={styles.cards}>
            {themes.map((theme) => (
              <Card key={theme.id} theme={theme} label={theme.name} on={chosen === theme.id} onPick={() => pick(theme.id)} />
            ))}
          </div>
        </div>
      </div>
    </Group>
  )
}

/** A theme in small, as Rex shows it: its text, its accent, its terminal colours. */
function Card({ theme, label, detail, on, onPick }: {
  theme: Theme
  label: string
  detail?: string
  on: boolean
  onPick: () => void
}) {
  const css = theme.css
  return (
    <button className={on ? `${styles.card} ${styles.on}` : styles.card} title={detail ? `${label}: ${detail}` : label} onClick={onPick}>
      <span className={styles.preview} style={{ background: color(css['--super-term-bg'] ?? css['--super-bg']) }}>
        <span className={styles.sample}>
          <span style={{ color: color(css['--super-text']) }}>Aa</span>
          <span className={styles.prompt} style={{ background: color(css['--super-accent-dim']), color: color(css['--super-accent']) }}>
            ~/
          </span>
          <span className={styles.accent} style={{ background: color(css['--super-accent']) }} />
        </span>
        <span className={styles.dots}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <span key={i} style={{ background: color(css[`--super-tt-${i}`]) }} />
          ))}
        </span>
      </span>
      <span className={styles.label}>{label}</span>
      {detail && <span className={styles.detail}>{detail}</span>}
    </button>
  )
}

/** Rex writes colours as "R G B" or as any CSS colour. */
function color(value: string | undefined) {
  if (!value) return undefined
  return /^\d/.test(value) ? `rgb(${value})` : value
}
