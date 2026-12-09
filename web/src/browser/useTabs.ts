import { useEffect, useState } from 'react'
import { call, on, type BrowserState, type DevPort } from '../bridge'

/** A browser tab: its page is the shell's web view `${root}#${id}`. */
export type Tab = { id: string; url: string | null }
type FolderTabs = { tabs: Tab[]; active: string | null }

const storageKey = 'browserTabs'

function stored(): Record<string, FolderTabs> {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? '{}')
  } catch {
    return {}
  }
}

const newId = () => Math.random().toString(36).slice(2, 10)
const originOf = (url: string | null) => {
  try {
    return url ? new URL(url).origin : null
  } catch {
    return null
  }
}

/** The browser's tabs for the folder at `root`, kept for the next launch: what each shows, the
    one picked, and opening, picking and closing them. The first time a folder's browser opens,
    a tab shows its first dev server. */
export function useTabs(root: string | null, active: boolean, ports: DevPort[] | null) {
  const [all, setAll] = useState<Record<string, FolderTabs>>(stored)
  const [states, setStates] = useState<Record<string, BrowserState>>({})
  useEffect(() => on('browser', (state) => setStates((s) => ({ ...s, [state.key]: state }))), [])

  const mine = root ? (all[root] ?? { tabs: [], active: null }) : null
  const keyOf = (id: string) => `${root}#${id}`

  const update = (change: (tabs: FolderTabs) => FolderTabs) => {
    if (!root) return
    setAll((a) => ({ ...a, [root]: change(a[root] ?? { tabs: [], active: null }) }))
  }

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(all))
    } catch {}
  }, [all])

  // The first visit opens the folder's first dev server.
  useEffect(() => {
    if (!active || !root || ports === null || root in all) return
    const id = newId()
    update(() => ({ tabs: ports[0] ? [{ id, url: `http://localhost:${ports[0].port}` }] : [], active: ports[0] ? id : null }))
  }, [active, root, ports])

  // Each tab keeps where its page went, for the next launch.
  useEffect(() => {
    if (!root || !mine) return
    const moved = mine.tabs.some((t) => states[keyOf(t.id)]?.url && states[keyOf(t.id)]!.url !== t.url)
    if (moved) update((f) => ({ ...f, tabs: f.tabs.map((t) => ({ ...t, url: states[keyOf(t.id)]?.url ?? t.url })) }))
  }, [states, root])

  /** Shows `url`: in the tab already on its site, else in the picked tab when it is blank,
      else in a new tab. */
  const open = (url: string) => {
    if (!root || !mine) return
    const origin = originOf(url)
    const same = mine.tabs.find((t) => originOf(states[keyOf(t.id)]?.url ?? t.url) === origin)
    const blank = mine.tabs.find((t) => t.id === mine.active && !t.url && !states[keyOf(t.id)]?.url)
    const tab = same ?? blank
    if (tab) {
      update((f) => ({ ...f, active: tab.id }))
      if (!same || (states[keyOf(tab.id)]?.url ?? tab.url) !== url) call('browserGo', { key: keyOf(tab.id), action: 'load', url })
      return
    }
    const id = newId()
    update((f) => ({ tabs: [...f.tabs, { id, url }], active: id }))
  }

  const add = () => {
    const id = newId()
    update((f) => ({ tabs: [...f.tabs, { id, url: null }], active: id }))
  }

  const select = (id: string) => update((f) => ({ ...f, active: id }))

  /** Closes a tab and lets its page go; the tab beside it is picked. */
  const close = (id: string) => {
    call('browserClose', keyOf(id))
    update((f) => {
      const i = f.tabs.findIndex((t) => t.id === id)
      const tabs = f.tabs.filter((t) => t.id !== id)
      const active = f.active === id ? (tabs[i] ?? tabs[i - 1] ?? null)?.id ?? null : f.active
      return { tabs, active }
    })
  }

  const current = mine?.tabs.find((t) => t.id === mine.active) ?? null
  const go = (action: 'back' | 'forward' | 'reload' | 'load', url?: string) => {
    if (current) call('browserGo', { key: keyOf(current.id), action, url })
    else if (action === 'load' && url) open(url)
  }

  return {
    tabs: mine?.tabs ?? [],
    current,
    currentKey: current ? keyOf(current.id) : null,
    state: current ? (states[keyOf(current.id)] ?? null) : null,
    stateOf: (id: string) => states[keyOf(id)] ?? null,
    open,
    add,
    select,
    close,
    go,
  }
}
