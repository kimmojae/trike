import { useEffect, useRef } from 'react'
import { call, useBridgeEvent } from './bridge'
import { useStored } from './useStored'

const levels = [0.75, 0.85, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.75, 2]

/** ⌘+, ⌘- and ⌘0 as the user has them in Cursor: used in the card's text (code, Markdown, a
    diff), only the text grows or shrinks, kept for the next launch; anywhere else (the sidebar,
    a browser page), the whole window. `inText` says whether the card's text was clicked last. */
export function useTextZoom(inText: () => boolean) {
  const [scale, setScale] = useStored('textScale', 1)
  useEffect(() => document.documentElement.style.setProperty('--text-scale', String(scale)), [scale])
  useBridgeEvent('zoomKey', (step) => {
    // ⌘0 is the actual size wherever it's pressed: the text and the window both.
    if (step === 0) {
      setScale(1)
      return call('zoom', 0)
    }
    if (!inText()) return call('zoom', step)
    const at = levels.findIndex((l) => Math.abs(l - scale) < 0.01)
    setScale(step === 0 ? 1 : levels[Math.min(Math.max((at < 0 ? 3 : at) + step, 0), levels.length - 1)])
  })
}

/** Where the pointer last went down: the sidebar or the card. The card's, to begin with. */
export function useLastRegion() {
  const region = useRef<'sidebar' | 'card'>('card')
  return {
    region,
    sidebar: { onPointerDownCapture: () => (region.current = 'sidebar') },
    card: { onPointerDownCapture: () => (region.current = 'card') },
  }
}
