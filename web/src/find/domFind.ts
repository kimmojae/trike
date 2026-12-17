import { useEffect, useRef, useState } from 'react'
import type { FindQuery, FindResult } from './FindBar'

// Search runs over the text the page shows, its matches painted with the CSS Custom
// Highlight API so the page's own nodes are never touched.
const MAX_MATCHES = 10_000
// Text in different blocks of these never runs together into one match.
const BLOCKS = 'p,li,h1,h2,h3,h4,h5,h6,pre,td,th,div,blockquote,dt,dd,summary,figcaption'

export function compile(query: FindQuery): RegExp | null | 'invalid' {
  if (!query.text) return null
  let source = query.regex ? query.text : query.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (query.wholeWord) source = `\\b(?:${source})\\b`
  try {
    return new RegExp(source, query.caseSensitive ? 'g' : 'gi')
  } catch {
    return 'invalid'
  }
}

/** Where `pattern` (from `compile`) matches in `text`, as [start, end], up to MAX_MATCHES. An
    empty match is passed over, so a pattern such as `a*` doesn't stop the search. */
export function matchAll(pattern: RegExp, text: string): [number, number][] {
  const found: [number, number][] = []
  pattern.lastIndex = 0
  for (let m = pattern.exec(text); m && found.length < MAX_MATCHES; m = pattern.exec(text)) {
    if (!m[0]) {
      pattern.lastIndex++
      continue
    }
    found.push([m.index, m.index + m[0].length])
  }
  return found
}

/** Every match of `pattern` in the text under `root`, less what lies in `[data-find-skip]`. */
function search(root: Element, pattern: RegExp): Range[] {
  const nodes: Text[] = []
  const starts: number[] = []
  let text = ''
  let block: Element | null = null
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement
    if (!parent || parent.closest('[data-find-skip]')) continue
    const next = parent.closest(BLOCKS)
    if (block && next !== block) text += '\n'
    block = next
    nodes.push(node)
    starts.push(text.length)
    text += node.data
  }

  // The text node an offset falls in, by binary search.
  const at = (offset: number) => {
    let lo = 0
    let hi = starts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (starts[mid] <= offset) lo = mid
      else hi = mid - 1
    }
    return lo
  }

  return matchAll(pattern, text).map(([start, end]) => {
    const a = at(start)
    const b = at(end - 1)
    const range = document.createRange()
    range.setStart(nodes[a], start - starts[a])
    range.setEnd(nodes[b], end - starts[b])
    return range
  })
}

/** Scrolls `range` into the middle of the view when it is out of sight. */
function reveal(range: Range) {
  const el = range.startContainer.parentElement
  if (!el) return
  // A small element (a token of code) is centred whole; in a long paragraph, the match is.
  if (el.getBoundingClientRect().height < 60) return el.scrollIntoView({ block: 'center', inline: 'nearest' })
  el.scrollIntoView({ block: 'nearest' })
  let scroller: HTMLElement | null = el.parentElement
  while (scroller && !(scroller.scrollHeight > scroller.clientHeight && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) {
    scroller = scroller.parentElement
  }
  if (!scroller) return
  const r = range.getBoundingClientRect()
  const s = scroller.getBoundingClientRect()
  if (r.top < s.top + 48 || r.bottom > s.bottom - 16) scroller.scrollTop += r.top - s.top - scroller.clientHeight / 3
}

function paint(ranges: Range[], current: number | undefined) {
  CSS.highlights.set('find', new Highlight(...ranges))
  if (current === undefined) CSS.highlights.delete('find-current')
  else CSS.highlights.set('find-current', new Highlight(ranges[current]))
}

function clear() {
  CSS.highlights.delete('find')
  CSS.highlights.delete('find-current')
}

/** Finds `query` (null while the bar is closed) in the element marked `[data-find]` inside
    `scope`, keeping up as the text changes: a file read again, its code coloured. */
export function useDomFind(scope: React.RefObject<HTMLElement | null>, query: FindQuery | null) {
  const [result, setResult] = useState<FindResult>({ count: 0, current: undefined })
  const ranges = useRef<Range[]>([])
  const current = useRef<number | undefined>(undefined)

  useEffect(() => {
    const el = scope.current
    const pattern = query && compile(query)
    if (!el || !pattern || pattern === 'invalid') {
      ranges.current = []
      current.current = undefined
      clear()
      setResult({ count: 0, current: undefined, invalid: pattern === 'invalid' })
      return
    }

    // A new query goes to the match asked for, else the first from the top of the view down.
    // Until the text is there to search (a file still being read), each run is a new one.
    let waiting = true
    const run = (fresh: boolean) => {
      const root = el.querySelector('[data-find]')
      const found = root ? search(root, pattern) : []
      fresh ||= waiting
      waiting = !found.length
      let index: number | undefined
      if (!found.length) index = undefined
      else if (fresh && query.at !== undefined) index = Math.min(query.at, found.length - 1)
      else if (fresh) {
        const top = el.getBoundingClientRect().top
        index = found.findIndex((r) => r.getBoundingClientRect().bottom > top)
        if (index < 0) index = 0
      } else index = Math.min(current.current ?? 0, found.length - 1)
      ranges.current = found
      current.current = index
      paint(found, index)
      if (fresh && index !== undefined) reveal(found[index])
      setResult({ count: found.length, current: index })
    }
    run(true)

    let frame = 0
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => run(false))
    })
    observer.observe(el, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      clear()
    }
  }, [scope, query])

  const navigate = (direction: 'next' | 'previous') => {
    const count = ranges.current.length
    if (!count) return
    const step = direction === 'next' ? 1 : -1
    const index = current.current === undefined ? 0 : (current.current + step + count) % count
    current.current = index
    paint(ranges.current, index)
    reveal(ranges.current[index])
    setResult({ count, current: index })
  }

  return { result, navigate }
}
