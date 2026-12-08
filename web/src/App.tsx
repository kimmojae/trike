import { useEffect, useState } from 'react'
import { call, inShell, on, type State } from './bridge'
import { applyTheme } from './theme'
import styles from './App.module.css'

const name = (path: string) => path.split('/').filter(Boolean).pop() ?? path

function storedSidebarOpen() {
  try {
    return localStorage.getItem('sidebarOpen') !== 'false'
  } catch {
    return true
  }
}

export function App() {
  const [state, setState] = useState<State>({ items: [], selected: null, theme: null })
  const [pong, setPong] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(storedSidebarOpen)

  useEffect(() => {
    try {
      localStorage.setItem('sidebarOpen', String(sidebarOpen))
    } catch {}
  }, [sidebarOpen])

  // ⌃⌘S and View › Hide Sidebar in the menu bar.
  useEffect(() => on('toggleSidebar', () => setSidebarOpen((open) => !open)), [])

  useEffect(() => {
    const show = (next: State) => {
      setState(next)
      applyTheme(next.theme)
    }
    const offState = on('state', show)
    const offTheme = on('theme', (theme) => {
      setState((s) => ({ ...s, theme }))
      applyTheme(theme)
    })
    call<State>('hello').then(show)
    call<string>('ping').then(setPong)
    return () => {
      offState()
      offTheme()
    }
  }, [])

  const { items, selected, theme } = state

  return (
    <div className={sidebarOpen ? styles.window : `${styles.window} ${styles.collapsed}`}>
      <button
        className={styles.sidebarToggle}
        title={sidebarOpen ? '사이드바 가리기 (⌃⌘S)' : '사이드바 보기 (⌃⌘S)'}
        onClick={() => setSidebarOpen((open) => !open)}
      >
        <SidebarIcon />
      </button>
      <aside className={styles.sidebar}>
        {/* The traffic lights sit at the left of this row. */}
        <div className={styles.titlebar} data-drag />
        <div className={styles.section}>열린 항목</div>
        <ul className={styles.items}>
          {items.map((item) => (
            <li
              key={item}
              className={item === selected ? styles.on : undefined}
              title={item}
              onClick={() => call('select', item)}
            >
              {name(item)}
            </li>
          ))}
        </ul>
      </aside>

      <main className={styles.card}>
        <header className={styles.cardHeader} data-drag>
          <span className={styles.title}>{selected ? name(selected) : 'Trike'}</span>
        </header>
        <div className={styles.cardBody}>
          {selected ? (
            <p className={styles.path}>{selected}</p>
          ) : (
            <p className={styles.muted}>열린 항목이 없어요. ⌘O로 파일이나 폴더를 열어요.</p>
          )}
          <dl className={styles.facts}>
            <dt>다리</dt>
            <dd>{pong || '…'}</dd>
            <dt>테마</dt>
            <dd>{theme ? `${theme.name} (${theme.id})` : inShell ? '없음' : '브라우저'}</dd>
          </dl>
        </div>
      </main>
    </div>
  )
}

/** The sidebar.left symbol: a rounded window with its left column marked. */
function SidebarIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4">
      <rect x="2" y="3.5" width="14" height="11" rx="2.5" />
      <path d="M7 3.5v11" />
      <path d="M3.9 6.3h1.4M3.9 8.3h1.4M3.9 10.3h1.4" strokeLinecap="round" />
    </svg>
  )
}
