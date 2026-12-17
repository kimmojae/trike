import { useEffect, useRef } from 'react'
import { call, type Item } from './bridge'

/** The window's keys that the menu bar doesn't have: ⌘1–⌘9 go to the open items in order, and
    ⌘← folds every folder of the tree, unless the key is moving a caret in a text field. */
export function useShortcuts(items: Item[], foldTree: () => void) {
  // The latest of both, so the listener is added once.
  const latest = useRef({ items, foldTree })
  latest.current = { items, foldTree }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return
      if (event.key === 'ArrowLeft') {
        if (isTyping(event.target)) return
        event.preventDefault()
        latest.current.foldTree()
        return
      }
      const item = latest.current.items[Number(event.key) - 1]
      if (!item) return
      event.preventDefault()
      call('select', item.path)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** A key pressed at `target` is for a text field or an editor, not for the window. */
export const isTyping = (target: EventTarget | null) => {
  const el = target as HTMLElement
  return el.isContentEditable || !!el.closest('input, textarea')
}
