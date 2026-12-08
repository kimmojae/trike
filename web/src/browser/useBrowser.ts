import { useEffect, useState } from 'react'
import { call, on, type BrowserState, type DevPort } from '../bridge'

/** The browser of the folder at `root`: where it is, and the dev servers running in the folder. */
export function useBrowser(root: string | null, active: boolean) {
  const [states, setStates] = useState<Record<string, BrowserState>>({})
  // null until the shell has answered.
  const [ports, setPorts] = useState<DevPort[] | null>(null)

  useEffect(() => on('browser', (state) => setStates((all) => ({ ...all, [state.key]: state }))), [])

  // The ports are read when the browser opens and whenever the window comes back.
  useEffect(() => {
    setPorts(null)
    if (!root || !active) return
    let live = true
    const read = () => call<DevPort[]>('devPorts', root).then((p) => live && setPorts(p ?? []))
    read()
    window.addEventListener('focus', read)
    return () => {
      live = false
      window.removeEventListener('focus', read)
    }
  }, [root, active])

  const go = (action: 'back' | 'forward' | 'reload' | 'load', url?: string) => {
    if (root) call('browserGo', { key: root, action, url })
  }

  return { state: root ? (states[root] ?? null) : null, ports, go }
}

/** What someone typed in the address bar as a URL: `5173` and `localhost:5173` mean the dev server. */
export function toURL(text: string): string | null {
  const value = text.trim()
  if (!value || /\s/.test(value)) return null
  if (/^\d+$/.test(value)) return `http://localhost:${value}`
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return value
  return `http://${value}`
}
