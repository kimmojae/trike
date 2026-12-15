import { useEffect, useState, type ReactNode } from 'react'
import { Blocks, Check, ChevronsUpDown, CodeXml, Palette, Search, Settings as GearIcon, type LucideIcon } from 'lucide-react'
import { call, on, type Settings as State, type Theme } from '../bridge'
import { applyTheme } from '../theme'
import { toURL } from '../browser/useBrowser'
import styles from './Settings.module.css'

type Page = {
  id: 'general' | 'editor' | 'themes' | 'integrations'
  title: string
  icon: LucideIcon
  tile: string
  keywords: string
  /** Starts another bunch in the sidebar, set apart as Rex sets its own. */
  apart?: boolean
}

// Each page's tile takes a colour of the theme's terminal palette, as Rex's tiles have colours.
const pages: Page[] = [
  { id: 'general', title: 'General', icon: GearIcon, tile: '--super-tt-8', keywords: 'login startup launch default markdown finder command terminal cli' },
  { id: 'editor', title: 'Editor', icon: CodeXml, tile: '--super-tt-4', keywords: 'editor open code word wrap line' },
  { id: 'themes', title: 'Themes', icon: Palette, tile: '--super-tt-5', keywords: 'theme appearance light dark color colour rex', apart: true },
  { id: 'integrations', title: 'Integrations', icon: Blocks, tile: '--super-tt-2', keywords: 'integrations rex doop design canvas terminal', apart: true },
]

/** The Settings window (⌘,), laid out as Rex's: a sidebar of pages with a search field, then
    the page in rounded groups. */
export function Settings() {
  const [state, setState] = useState<State | null>(null)
  const [page, setPage] = useState<Page['id']>('general')
  const [query, setQuery] = useState('')

  useEffect(() => {
    const show = (next: State) => {
      setState(next)
      applyTheme(next.theme)
    }
    const off = on('settings', show)
    call<State>('hello').then(show)
    return off
  }, [])

  if (!state) return null

  const q = query.trim().toLowerCase()
  const shown = pages.filter((p) => !q || p.title.toLowerCase().includes(q) || p.keywords.includes(q))
  const current = pages.find((p) => p.id === page)!

  return (
    <div className={styles.settings}>
      <aside className={styles.sidebar}>
        {/* The traffic lights sit in this row. */}
        <div className={styles.lights} data-drag />
        <label className={styles.search}>
          <Search />
          <input
            placeholder="Search Settings"
            value={query}
            spellCheck={false}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && shown[0] && setPage(shown[0].id)}
          />
        </label>
        <div className={styles.app}>
          <img src="app-icon.png" alt="" />
          <div>
            <p>Trike</p>
            <p className={styles.appStatus}>{state.version && `Version ${state.version}`}</p>
          </div>
        </div>
        <nav className={styles.pages}>
          {shown.map((p) => (
            <button
              key={p.id}
              className={[styles.page, p.id === page && styles.on, p.apart && !q && styles.apart].filter(Boolean).join(' ')}
              onClick={() => setPage(p.id)}
            >
              <span className={styles.tile} style={{ background: `var(${p.tile})` }}>
                <p.icon size={14} />
              </span>
              {p.title}
            </button>
          ))}
        </nav>
      </aside>
      <main className={styles.main}>
        <header className={styles.header} data-drag>
          <h1>{current.title}</h1>
        </header>
        <div className={styles.body}>
          {page === 'general' ? (
            <General state={state} />
          ) : page === 'editor' ? (
            <Editor state={state} />
          ) : page === 'themes' ? (
            <Themes state={state} />
          ) : (
            <Integrations state={state} />
          )}
        </div>
      </main>
    </div>
  )
}

function General({ state }: { state: State }) {
  return (
    <>
      <Group title="Launch">
        <Row title="Open at login" detail="Trike opens with the folders and files open when it last quit.">
          <Switch on={state.openAtLogin} label="Open at login" onChange={(on) => call('setOpenAtLogin', on)} />
        </Row>
      </Group>
      <Group title="System">
        <Row title="trike command" detail="Open files and folders from a terminal: trike . or trike README.md">
          {state.commandInstalled ? (
            <span className={styles.muted}>Installed</span>
          ) : (
            <button className={styles.button} onClick={() => call('installCommand')}>
              Install
            </button>
          )}
        </Row>
        <Row title="Default app for Markdown" detail="Double-clicking a .md file in Finder opens it in Trike.">
          {state.markdownDefault ? (
            <span className={styles.muted}>Trike</span>
          ) : (
            <button className={styles.button} onClick={() => call('makeMarkdownDefault')}>
              Use Trike
            </button>
          )}
        </Row>
      </Group>
    </>
  )
}

function Editor({ state }: { state: State }) {
  return (
    <>
      <Group title="Code Editor">
        <Row title="Open in" detail="The editor the header button and the right-click menu open files in.">
          {state.editors.length ? (
            <span className={styles.select}>
              <select value={state.editor ?? ''} onChange={(e) => call('setEditor', e.target.value)}>
                {state.editors.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
              <ChevronsUpDown />
            </span>
          ) : (
            <span className={styles.muted}>No code editor found</span>
          )}
        </Row>
      </Group>
      <Group title="Code">
        <Row title="Word wrap" detail="Long lines of code and diffs go on below instead of off to the right. ⌥Z switches it.">
          <Switch on={state.wrap} label="Word wrap" onChange={(on) => call('setWrap', on)} />
        </Row>
      </Group>
    </>
  )
}

function Integrations({ state }: { state: State }) {
  // Doop is a web app: its icon is the one the Doop set here serves.
  const [doopIcon, setDoopIcon] = useState<string | null>(null)
  const doopURL = state.doop ? toURL(state.doop) : null
  useEffect(() => {
    if (!doopURL) return setDoopIcon(null)
    let live = true
    call<string | null>('doopIcon', new URL(doopURL).origin).then((icon) => live && setDoopIcon(icon ?? null))
    return () => {
      live = false
    }
  }, [doopURL])

  return (
    <>
      {/* Trike is a viewer on its own: each app it works with is off until switched on. */}
      <Group title="Apps">
        <Row title="Rex" icon={state.rexIcon} detail="Show in Rex (⇧⌘E) goes to the Rex terminal working in a folder.">
          {state.rexInstalled ? (
            <Switch on={state.rexOn} label="Rex" onChange={(on) => call('setRexOn', on)} />
          ) : (
            <span className={styles.muted}>Not installed</span>
          )}
        </Row>
        <Row title="Doop" icon={doopIcon} detail="The Design button shows the folder's Doop canvas. Doop on the web or a local server, not the desktop app.">
          <Switch on={state.doopOn} label="Doop" onChange={(on) => call('setDoopOn', on)} />
        </Row>
        {state.doopOn && (
          <Row title="Doop address" indent={!!doopIcon} detail="Such as localhost:4300 or https://doop.design.">
            <Address value={state.doop ?? ''} placeholder="localhost:4300" onSave={(text) => call('setDoop', text)} />
          </Row>
        )}
      </Group>
    </>
  )
}

function Themes({ state }: { state: State }) {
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

/** A text field that saves when it is left or return is pressed, with a check beside it for a
    moment once it has. */
function Address({ value, placeholder, onSave }: { value: string; placeholder: string; onSave: (text: string) => void }) {
  const [text, setText] = useState(value)
  const [saved, setSaved] = useState(false)
  useEffect(() => setText(value), [value])
  useEffect(() => {
    if (!saved) return
    const hide = setTimeout(() => setSaved(false), 1600)
    return () => clearTimeout(hide)
  }, [saved])
  return (
    <div className={styles.fieldWrap}>
      <Check className={saved ? `${styles.saved} ${styles.shown}` : styles.saved} size={14} strokeWidth={2.25} aria-label="Saved" />
      <input
        className={styles.field}
        value={text}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (text.trim() === value) return
          onSave(text)
          setSaved(true)
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </div>
  )
}

/** An on/off switch, as in Rex's Settings. */
function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      className={on ? `${styles.switch} ${styles.on}` : styles.switch}
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
    />
  )
}

function Group({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.group}>
      <h2>{title}</h2>
      <div className={styles.box}>{children}</div>
    </section>
  )
}

function Row({ title, icon, indent, detail, children }: {
  title: string
  /** An app's icon before the title. */
  icon?: string | null
  /** Under the row above, its title lined up with that row's beside its icon. */
  indent?: boolean
  detail?: string
  children: ReactNode
}) {
  return (
    <div className={indent ? `${styles.row} ${styles.indent}` : styles.row}>
      {icon && <img className={styles.rowIcon} src={icon} alt="" />}
      <div>
        <div className={styles.rowTitle}>{title}</div>
        {detail && <div className={styles.rowDetail}>{detail}</div>}
      </div>
      {children}
    </div>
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
