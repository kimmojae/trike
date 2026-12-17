import { useEffect, useState, type ComponentType } from 'react'
import { Blocks, ChevronsUpDown, CodeXml, LayoutPanelLeft, Palette, Search, Settings as GearIcon, type LucideIcon } from 'lucide-react'
import { call, useBridgeEvent, type Settings as State } from '../bridge'
import { applyTheme } from '../theme'
import { toURL } from '../browser/useBrowser'
import { Address, Group, Row, Switch } from './controls'
import { Spaces } from './Spaces'
import { Themes } from './Themes'
import styles from './Settings.module.css'

type Page = {
  id: 'general' | 'editor' | 'spaces' | 'themes' | 'integrations'
  title: string
  icon: LucideIcon
  tile: string
  keywords: string
  /** Starts another bunch in the sidebar, set apart as Rex sets its own. */
  apart?: boolean
  body: ComponentType<{ state: State }>
}

// Each page's tile takes a colour of the theme's terminal palette, as Rex's tiles have colours.
const pages: Page[] = [
  { id: 'general', title: 'General', icon: GearIcon, tile: '--super-tt-8', keywords: 'login startup launch default markdown finder command terminal cli', body: General },
  { id: 'editor', title: 'Editor', icon: CodeXml, tile: '--super-tt-4', keywords: 'editor open code word wrap line', body: Editor },
  { id: 'spaces', title: 'Spaces', icon: LayoutPanelLeft, tile: '--super-tt-6', keywords: 'spaces work personal folder sidebar company icon symbol', body: Spaces },
  { id: 'themes', title: 'Themes', icon: Palette, tile: '--super-tt-5', keywords: 'theme appearance light dark color colour rex', apart: true, body: Themes },
  { id: 'integrations', title: 'Integrations', icon: Blocks, tile: '--super-tt-2', keywords: 'integrations rex doop design canvas terminal', apart: true, body: Integrations },
]

const isPage = (id: string | null): id is Page['id'] => pages.some((p) => p.id === id)

/** The Settings window (⌘,), laid out as Rex's: a sidebar of pages with a search field, then
    the page in rounded groups. */
export function Settings() {
  const [state, setState] = useState<State | null>(null)
  const [page, setPage] = useState<Page['id']>('general')
  const [query, setQuery] = useState('')

  const show = (next: State) => {
    setState(next)
    applyTheme(next.theme)
  }
  useBridgeEvent('settings', show)
  useBridgeEvent('openPage', (id) => isPage(id) && setPage(id))
  useEffect(() => {
    call<State & { openPage: string | null }>('hello').then((first) => {
      show(first)
      if (isPage(first.openPage)) setPage(first.openPage)
    })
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
          <current.body state={state} />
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

