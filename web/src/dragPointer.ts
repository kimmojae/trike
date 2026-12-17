import type { PointerEvent as ReactPointerEvent } from 'react'

/** Follows the pointer pressed on a handle until it lifts: `move` on each move, then `end`, as
    the sidebar's edge and the editor's divider are dragged. */
export function dragPointer(event: ReactPointerEvent<HTMLElement>, move: (event: PointerEvent) => void, end: () => void) {
  const handle = event.currentTarget
  handle.setPointerCapture(event.pointerId)
  const stop = () => {
    end()
    handle.removeEventListener('pointermove', move)
    handle.removeEventListener('pointerup', stop)
    handle.removeEventListener('pointercancel', stop)
  }
  handle.addEventListener('pointermove', move)
  handle.addEventListener('pointerup', stop)
  handle.addEventListener('pointercancel', stop)
}
