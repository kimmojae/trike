import { useEffect, useRef, useState } from 'react'
import { call, useBridgeEvent, type BrowserState, type DevPort } from '../bridge'

/** One web view of the shell's, named `key` (a folder's browser, or its Design mode): where it
    is, and, given `root`, the dev servers running in that folder. */
export function useBrowser(key: string | null, active: boolean, root: string | null = null) {
  const [states, setStates] = useState<Record<string, BrowserState>>({})
  // null until the shell has answered.
  const [ports, setPorts] = useState<DevPort[] | null>(null)

  // Only views of its own kind are kept (`design:` ones for Design mode, also while no folder is
  // shown), not the browser's tabs, whose states useTabs keeps and lets go; never having had a
  // key, as when asked for the dev servers alone, none.
  const kind = useRef<string | null>(null)
  if (key) kind.current = key.split(':')[0]
  useBridgeEvent('browser', (state) => {
    if (kind.current !== null && state.key.split(':')[0] === kind.current) setStates((all) => ({ ...all, [state.key]: state }))
  })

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
    if (key) call('browserGo', { key, action, url })
  }

  return { state: key ? (states[key] ?? null) : null, ports, go }
}

/** What someone typed in the address bar: an address as `toURL` reads it, or else words to search
    the web for. */
export function toAddress(text: string): string | null {
  const value = text.trim()
  if (!value) return null
  const looksLikeAddress = /^\d+$/.test(value) || /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ||
    (!/\s/.test(value) && (/^localhost(:\d+)?(\/|$)/i.test(value) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$)/.test(value)))
  return looksLikeAddress ? toURL(value) : `https://www.google.com/search?q=${encodeURIComponent(value)}`
}

/** Text as a URL: `5173` and `localhost:5173` mean the dev server. */
export function toURL(text: string): string | null {
  const value = text.trim()
  if (!value || /\s/.test(value)) return null
  if (/^\d+$/.test(value)) return `http://localhost:${value}`
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return value
  return `http://${value}`
}
