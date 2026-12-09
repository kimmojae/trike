import { useEffect, type DependencyList, type RefObject } from 'react'

export type Rect = { x: number; y: number; width: number; height: number }

/** Keeps a native view the shell lays over the page (a web view, a Quick Look preview) on the
    room `box` leaves for it: `show` gets the room's rect now and whenever it moves or resizes,
    and `hide` runs when the room goes away. With `show` null nothing is shown. The effect runs
    again when `deps` change, as useEffect's do. */
export function useOverlay(box: RefObject<HTMLElement | null>, show: ((rect: Rect) => void) | null, hide: () => void, deps: DependencyList) {
  useEffect(() => {
    const el = box.current
    if (!el || !show) return
    const report = () => {
      const r = el.getBoundingClientRect()
      show({ x: r.x, y: r.y, width: r.width, height: r.height })
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(el)
    window.addEventListener('resize', report)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', report)
      hide()
    }
  }, deps)
}
