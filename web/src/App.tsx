import { useEffect, useState } from 'react'
import { call, on, type State } from './bridge'
import { FilePane, isMarkdown, type View } from './FilePane'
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
  const [state, setState] = useState<State>({ items: [], selected: null, theme: null, codeFont: null })
  const [sidebarOpen, setSidebarOpen] = useState(storedSidebarOpen)
  // Markdown shows rendered or as its source.
  const [view, setView] = useState<View>('preview')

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
    return () => {
      offState()
      offTheme()
    }
  }, [])

  useEffect(() => {
    const root = document.documentElement.style
    if (state.codeFont) root.setProperty('--code-font', JSON.stringify(state.codeFont))
    else root.removeProperty('--code-font')
  }, [state.codeFont])

  const { items, selected } = state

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
          {selected && isMarkdown(selected) && (
            <div className={styles.segmented}>
              <button className={view === 'preview' ? styles.on : undefined} title="보기" onClick={() => setView('preview')}>
                <EyeIcon />
              </button>
              <button className={view === 'source' ? styles.on : undefined} title="원문" onClick={() => setView('source')}>
                <CodeIcon />
              </button>
            </div>
          )}
        </header>
        {selected ? (
          <FilePane key={selected} path={selected} view={view} />
        ) : (
          <p className={styles.empty}>열린 항목이 없어요. ⌘O로 파일이나 폴더를 열어요.</p>
        )}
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

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
    </svg>
  )
}

function CodeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" />
    </svg>
  )
}
