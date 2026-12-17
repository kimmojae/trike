import { useEffect, useRef, useState } from 'react'
import { call, on, useBridgeEvent } from './bridge'
import { isTyping } from './useShortcuts'

/** Focus mode (⇧⌘↩): the card alone, full screen, for reading a file or presenting it. It can
    put a Markdown file's contents away too, for a page with nothing beside it. */
export function useFocusMode() {
  const [focus, setFocus] = useState(false)
  // Whether focus mode put the window in full screen, so leaving it takes the window back.
  const focusFullScreen = useRef(false)
  const [contents, setContents] = useState(true)
  useBridgeEvent('focus', () => setFocus((f) => !f))

  const wasFocus = useRef(false)
  useEffect(() => {
    document.documentElement.toggleAttribute('data-focus', focus)
    document.documentElement.toggleAttribute('data-no-contents', focus && !contents)
    if (focus === wasFocus.current) return
    wasFocus.current = focus
    if (focus) {
      // Light or dark and zoom changed in focus mode go back as it ends.
      call('focus', true)
      call<boolean>('setFullScreen', true).then((changed) => (focusFullScreen.current = !!changed))
    } else {
      call('focus', false)
      if (focusFullScreen.current) {
        focusFullScreen.current = false
        call('setFullScreen', false)
      }
    }
  }, [focus, contents])
  // Esc leaves it, unless it's for a field or the editor; so does leaving full screen.
  useEffect(() => {
    if (!focus) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isTyping(event.target)) return
      setFocus(false)
    }
    const offFullScreen = on('fullScreen', (full) => {
      if (!full) {
        focusFullScreen.current = false
        setFocus(false)
      }
    })
    window.addEventListener('keydown', onKey)
    return () => {
      offFullScreen()
      window.removeEventListener('keydown', onKey)
    }
  }, [focus])

  return { focus, contents, toggleContents: () => setContents((c) => !c) }
}
