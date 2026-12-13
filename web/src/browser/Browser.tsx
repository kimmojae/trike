import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { call, type BrowserState, type DevPort } from '../bridge'
import { toAddress } from './useBrowser'
import { useOverlay } from '../useOverlay'
import { FadedLogo } from '../Empty'
import type { Tab } from './useTabs'
import styles from './Browser.module.css'
import tabStyles from '../Tabs.module.css'
import { ChevronLeft, ChevronRight, Globe, Plus, RotateCw, X } from 'lucide-react'

type Go = (action: 'back' | 'forward' | 'reload' | 'load', url?: string) => void

/** Back, forward, reload and the address (or words to search for), as a browser has them. */
export function BrowserBar({ state, go, focus }: {
  state: BrowserState | null
  go: Go
  /** Changes when a blank tab is made, to put the caret in the address. */
  focus?: number
}) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focus) input.current?.focus()
  }, [focus])
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(false)
  const shown = state?.url ?? ''

  useEffect(() => {
    if (!editing) setText(shown.replace(/^https?:\/\//, ''))
  }, [shown, editing])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const url = toAddress(text)
    if (url) go('load', url)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }

  return (
    <div className={styles.bar}>
      <button className={styles.button} title="Back" disabled={!state?.canGoBack} onClick={() => go('back')}>
        <ChevronLeft size={15} />
      </button>
      <button className={styles.button} title="Forward" disabled={!state?.canGoForward} onClick={() => go('forward')}>
        <ChevronRight size={15} />
      </button>
      <button className={styles.button} title="Reload" disabled={!state} onClick={() => go('reload')}>
        <RotateCw size={14} />
      </button>
      <form className={styles.address} onSubmit={submit}>
        <PageIcon icon={state?.icon} size={13} />
        <input
          ref={input}
          value={text}
          placeholder="Address or search"
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
          onFocus={(event) => {
            setEditing(true)
            event.target.select()
          }}
          onBlur={() => setEditing(false)}
          onKeyDown={(event) => event.key === 'Escape' && event.currentTarget.blur()}
        />
      </form>
    </div>
  )
}

/** The page's own icon, as a browser shows it; a globe while it has none. */
function PageIcon({ icon, size, className }: { icon?: string | null; size: number; className?: string }) {
  if (!icon) return <Globe className={className} size={size} />
  return <img className={className ? `${className} ${styles.favicon}` : styles.favicon} src={icon} width={size} height={size} alt="" />
}

/** The room in the card where the shell lays the page of the web view `viewKey`, or why there
    is no page. */
export function BrowserPage({ viewKey, home, state, go, covered, blank }: {
  viewKey: string
  /** Where a new view starts. */
  home?: string | null
  state: BrowserState | null
  go: Go
  /** Something of the page's lies over the card, such as ⌘P, so the web view steps aside. */
  covered: boolean
  /** What a tab with no page yet shows. */
  blank?: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const start = state ? undefined : (home ?? undefined)
  const visible = !state?.error && (!!state || !!start)

  useOverlay(
    box,
    visible && !covered ? (rect) => call('browserShow', { key: viewKey, url: start, rect }) : null,
    () => call('browserHide'),
    [viewKey, visible, start, covered],
  )

  if (state?.error) {
    return (
      <div className={styles.message}>
        <p>{state.error}</p>
        <button onClick={() => go('reload')}>Try Again</button>
      </div>
    )
  }
  if (!visible) return <>{blank}</>
  return <div className={styles.page} ref={box} />
}

/** A new tab's page, as a browser's lists favourites: the dev servers running in the folder,
    one click from opening in it. */
export function DevServers({ ports, onOpen }: { ports: DevPort[]; onOpen: (url: string) => void }) {
  return (
    <div className={`${styles.message} ${styles.newTab}`}>
      <FadedLogo />
      {ports.length ? (
        <div className={styles.servers}>
          <div className={styles.serversHeader}>Dev servers in this folder</div>
          {ports.map((p) => (
            <button key={p.port} className={styles.server} onClick={() => onOpen(`http://localhost:${p.port}`)}>
              <span className={styles.dot} />
              <span>localhost:{p.port}</span>
              {p.name && <span className={styles.serverName}>{p.name}</span>}
            </button>
          ))}
        </div>
      ) : (
        <p>No dev server is running in this folder.</p>
      )}
      <p className={styles.hint}>Or type an address or search above.</p>
    </div>
  )
}

/** The browser's tabs, along the top of the card as a folder's file tabs are (and drawn like
    them), the page's title on each; its address is on the row below. */
export function BrowserTabs({ tabs, current, titleOf, iconOf, onSelect, onClose, onAdd }: {
  tabs: Tab[]
  current: string | null
  titleOf: (tab: Tab) => string
  iconOf: (tab: Tab) => string | null | undefined
  onSelect: (id: string) => void
  onClose: (id: string) => void
  onAdd: () => void
}) {
  return (
    <div className={tabStyles.tabs}>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className={tab.id === current ? `${tabStyles.tab} ${tabStyles.active}` : tabStyles.tab}
          title={tab.url ?? 'New Tab'}
          data-no-drag
          onClick={() => onSelect(tab.id)}
          onAuxClick={(e) => e.button === 1 && onClose(tab.id)}
        >
          <PageIcon className={tabStyles.icon} icon={iconOf(tab)} size={14} />
          <span className={styles.tabTitle}>{titleOf(tab)}</span>
          <button
            className={tabStyles.close}
            title="Close Tab (⌘W)"
            onClick={(e) => {
              e.stopPropagation()
              onClose(tab.id)
            }}
          >
            <X size={12} />
          </button>
        </div>
      ))}
      <button className={styles.addTab} title="New Tab" onClick={onAdd}>
        <Plus size={14} />
      </button>
    </div>
  )
}
