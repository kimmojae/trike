import { useEffect, useRef, useState, type FormEvent } from 'react'
import { call, type BrowserState, type DevPort } from '../bridge'
import { toURL } from './useBrowser'
import styles from './Browser.module.css'
import { ChevronLeft, ChevronRight, Globe, RotateCw } from 'lucide-react'

type Go = (action: 'back' | 'forward' | 'reload' | 'load', url?: string) => void

const portOf = (url: string | null) => {
  try {
    return url ? Number(new URL(url).port) : null
  } catch {
    return null
  }
}

/** Back, forward, reload, the address and the folder's dev servers, in the card header. */
export function BrowserBar({ state, ports, go }: { state: BrowserState | null; ports: DevPort[]; go: Go }) {
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(false)
  const shown = state?.url ?? ''

  useEffect(() => {
    if (!editing) setText(shown.replace(/^https?:\/\//, ''))
  }, [shown, editing])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const url = toURL(text)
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
          value={text}
          placeholder="localhost:3000"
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
          onClick={() => go('load', `http://localhost:${p.port}`)}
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
export function BrowserPage({ viewKey, home, state, ports, go, covered }: {
  viewKey: string
  /** Where a new view starts; else the folder's first dev server. */
  home?: string
  state: BrowserState | null
  ports: DevPort[] | null
  go: Go
  /** Something of the page's lies over the card, such as ⌘P, so the web view steps aside. */
  covered: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const start = state ? undefined : (home ?? (ports?.[0] ? `http://localhost:${ports[0].port}` : undefined))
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
    return (
      <div className={styles.message}>
        {ports && <p>No dev server is running in this folder. Type an address above.</p>}
      </div>
    )
  }
  return <div className={styles.page} ref={box} />
}
