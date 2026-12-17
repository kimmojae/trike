import { call, inShell } from './bridge'

// WKWebView has no `-webkit-app-region`, so the page tells Swift where the window can be
// dragged: every [data-drag] element, minus the buttons and [data-no-drag] parts over it
// (inside it, or floating above it like the sidebar toggle).

type Rect = { x: number; y: number; width: number; height: number }

const toRect = (el: Element): Rect => {
  const r = el.getBoundingClientRect()
  return { x: r.x, y: r.y, width: r.width, height: r.height }
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

// What was sent last: the page changes all the time (a row hovered, a file read) while the
// regions stay put, and then nothing is sent.
let sent = ''

function report() {
  const drag = [...document.querySelectorAll('[data-drag]')].map(toRect)
  // Only holes over a region matter; the tree's and the card's buttons are elsewhere.
  const holes = [...document.querySelectorAll('button, a, input, [data-no-drag]')]
    .map(toRect)
    .filter((hole) => drag.some((region) => overlaps(region, hole)))
  const json = JSON.stringify({ drag, holes })
  if (json === sent) return
  sent = json
  call('dragRegions', { drag, holes })
}

export function watchDragRegions() {
  if (!inShell) return
  let queued = false
  const schedule = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      report()
    })
  }
  new ResizeObserver(schedule).observe(document.body)
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true })
  // Regions move during CSS transitions (the sidebar folding) without a resize or mutation.
  document.addEventListener('transitionend', schedule)
  schedule()
}
