import { useEffect, useState, type ReactNode } from 'react'
import { Check, ChevronsUpDown, Palette, Search, Settings as GearIcon, type LucideIcon } from 'lucide-react'
import { call, on, type Settings as State, type Theme } from '../bridge'
import { applyTheme } from '../theme'
import styles from './Settings.module.css'

type Page = { id: 'general' | 'themes'; title: string; icon: LucideIcon; tile: string; keywords: string }

// Each page's tile takes a colour of the theme's terminal palette, as Rex's tiles have colours.
const pages: Page[] = [
  { id: 'general', title: 'General', icon: GearIcon, tile: '--super-tt-8', keywords: 'editor open default markdown finder command terminal cli doop design canvas' },
  { id: 'themes', title: 'Themes', icon: Palette, tile: '--super-tt-5', keywords: 'theme appearance light dark color colour rex' },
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
        <nav className={styles.pages}>
          {shown.map((p) => (
            <button key={p.id} className={p.id === page ? `${styles.page} ${styles.on}` : styles.page} onClick={() => setPage(p.id)}>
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
        <div className={styles.body}>{page === 'general' ? <General state={state} /> : <Themes state={state} />}</div>
      </main>
    </div>
  )
}

function General({ state }: { state: State }) {
  return (
    <>
      <Group title="Editor">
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
      <Group title="Command Line">
        <Row title="trike command" detail="Open files and folders from a terminal: trike . or trike README.md">
          {state.commandInstalled ? (
            <span className={styles.muted}>Installed</span>
          ) : (
            <button className={styles.button} onClick={() => call('installCommand')}>
              Install
            </button>
          )}
        </Row>
      </Group>
      <Group title="Design">
        <Row title="Doop" detail="Your Doop's address, such as localhost:4300 or https://doop.design. It shows the Design button; leave it empty if you don't use Doop.">
          <Address value={state.doop ?? ''} placeholder="localhost:4300" onSave={(text) => call('setDoop', text)} />
        </Row>
      </Group>
      <Group title="Markdown">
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

function Themes({ state }: { state: State }) {
  return (
    <>
      <ThemeGroup appearance="light" state={state} />
      <ThemeGroup appearance="dark" state={state} />
    </>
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

function Group({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.group}>
      <h2>{title}</h2>
      <div className={styles.box}>{children}</div>
    </section>
  )
}

function Row({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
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
