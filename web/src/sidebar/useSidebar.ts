import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { on } from '../bridge'
import { useStored } from '../useStored'

const SIDEBAR_WIDTH = 268
const SIDEBAR_MIN = 200
const SIDEBAR_MAX = 480

/** The sidebar: shown or hidden (⌃⌘S, View › Hide Sidebar) and as wide as its edge was dragged,
    as in Rex; both carry over to the next launch. */
export function useSidebar() {
  const [open, setOpen] = useStored('sidebarOpen', true)
  const [width, setWidth] = useStored('sidebarWidth', SIDEBAR_WIDTH, {
    parse: (saved) => {
      const width = Number(saved)
      return width >= SIDEBAR_MIN && width <= SIDEBAR_MAX ? width : undefined
    },
  })
  const [resizing, setResizing] = useState(false)
  const toggle = () => setOpen((o) => !o)

  useEffect(() => on('toggleSidebar', toggle), [])

  // Dragging the edge sets the width.
  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const handle = event.currentTarget
    const startX = event.clientX
    const startWidth = width
    handle.setPointerCapture(event.pointerId)
    setResizing(true)
    const move = (e: PointerEvent) => setWidth(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, startWidth + e.clientX - startX)))
    const end = () => {
      setResizing(false)
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', end)
      handle.removeEventListener('pointercancel', end)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', end)
    handle.addEventListener('pointercancel', end)
  }

  return { open, width, resizing, toggle, startResize, resetWidth: () => setWidth(SIDEBAR_WIDTH) }
}
