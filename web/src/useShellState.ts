import { useEffect, useState } from 'react'
import { blankState, call, useBridgeEvent, type State } from './bridge'
import { applyTheme } from './theme'
import { forgetFolders } from './useStored'

/** What the shell says of the window: its state, read at hello and sent again on each change,
    with its theme, zoom and full screen put on the page; and the web addresses handed over, for
    App to open once a folder is shown. */
export function useShellState() {
  const [state, setState] = useState<State>(blankState)
  const [webQueue, setWebQueue] = useState<string[]>([])

  const show = (next: State) => {
    setState(next)
    applyTheme(next.theme)
  }
  const zoom = (z: number) => document.documentElement.style.setProperty('--zoom', String(z))
  const fullScreen = (on: boolean) => document.documentElement.toggleAttribute('data-full-screen', on)
  useBridgeEvent('state', show)
  useBridgeEvent('openWeb', (url) => setWebQueue((queue) => [...queue, url]))
  useBridgeEvent('theme', (theme) => {
    setState((s) => ({ ...s, theme }))
    applyTheme(theme)
  })
  useBridgeEvent('zoom', zoom)
  useBridgeEvent('fullScreen', fullScreen)
  useEffect(() => {
    call<State>('hello').then((first) => {
      show(first)
      if (first.zoom) zoom(first.zoom)
      fullScreen(!!first.fullScreen)
      if (first.openWeb?.length) setWebQueue(first.openWeb)
      forgetFolders(new Set([...first.items, ...first.recents].map((item) => item.path)))
    })
  }, [])

  useEffect(() => {
    const root = document.documentElement.style
    if (state.codeFont) root.setProperty('--code-font', JSON.stringify(state.codeFont))
    else root.removeProperty('--code-font')
  }, [state.codeFont])

  // Word wrap (⌥Z) is read by the code view's styles.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-wrap', state.wrap)
  }, [state.wrap])

  return { state, webQueue, setWebQueue }
}
