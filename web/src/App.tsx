import { useEffect, useState } from 'react'
import { call, inShell, on, type State } from './bridge'
import { applyTheme } from './theme'
import styles from './App.module.css'

const name = (path: string) => path.split('/').filter(Boolean).pop() ?? path

export function App() {
  const [state, setState] = useState<State>({ items: [], selected: null, theme: null })
  const [pong, setPong] = useState('')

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
    <div className={styles.window}>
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
