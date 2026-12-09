import { useEffect, useRef, useState, type FormEvent } from 'react'
import { call, type BrowserState, type DevPort } from '../bridge'
import { toAddress } from './useBrowser'
import type { Tab } from './useTabs'
import styles from './Browser.module.css'
import tabStyles from '../Tabs.module.css'
import { ChevronLeft, ChevronRight, Globe, Plus, RotateCw, X } from 'lucide-react'

type Go = (action: 'back' | 'forward' | 'reload' | 'load', url?: string) => void

const portOf = (url: string | null) => {
  try {
    return url ? Number(new URL(url).port) : null
  } catch {
    return null
  }
}

/** Back, forward, reload, the address (or words to search for) and the folder's dev servers,
    in the card header. A dev server opens through `onPort`, which picks or makes its tab. */
export function BrowserBar({ state, ports, go, onPort, focus }: {
  state: BrowserState | null
  ports: DevPort[]
  go: Go
  onPort?: (url: string) => void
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

  const current = portOf(state?.url ?? null)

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
        <Globe size={13} />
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
      {ports.map((p) => (
        <button
          key={p.port}
          className={p.port === current ? `${styles.port} ${styles.on}` : styles.port}
          title={`http://localhost:${p.port}`}
          onClick={() => (onPort ?? ((url: string) => go('load', url)))(`http://localhost:${p.port}`)}
        >
          <span className={styles.dot} />:{p.port}
          {p.name && <span className={styles.portName}>{p.name}</span>}
        </button>
      ))}
    </div>
  )
}

/** The room in the card where the shell lays the page of the web view `viewKey`, or why there
    is no page. */
export function BrowserPage({ viewKey, home, state, go, covered, empty }: {
  viewKey: string
  /** Where a new view starts. */
  home?: string | null
  state: BrowserState | null
  go: Go
  /** Something of the page's lies over the card, such as ⌘P, so the web view steps aside. */
  covered: boolean
  /** What a page with nothing to show says. */
  empty?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const start = state ? undefined : (home ?? undefined)
  const visible = !state?.error && (!!state || !!start)

  useEffect(() => {
    const el = box.current
    if (!el || !visible || covered) return
    const report = () => {
      const r = el.getBoundingClientRect()
      call('browserShow', { key: viewKey, url: start, rect: { x: r.x, y: r.y, width: r.width, height: r.height } })
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(el)
    window.addEventListener('resize', report)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', report)
      call('browserHide')
    }
  }, [viewKey, visible, start, covered])

  if (state?.error) {
    return (
      <div className={styles.message}>
        <p>{state.error}</p>
        <button onClick={() => go('reload')}>Try Again</button>
      </div>
    )
  }
  if (!visible) {
    return <div className={styles.message}>{empty && <p>{empty}</p>}</div>
  }
  return <div className={styles.page} ref={box} />
}

/** The browser's tabs, along the top of the card as a folder's file tabs are (and drawn like
    them), the page's title on each; its address is on the row below. */
export function BrowserTabs({ tabs, current, titleOf, onSelect, onClose, onAdd }: {
  tabs: Tab[]
  current: string | null
  titleOf: (tab: Tab) => string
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
          <Globe className={tabStyles.icon} size={14} />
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
