import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import styles from './Tooltips.module.css'

// WebKit's own tooltip waits over a second. A button's `title` shows here instead, as Rex's do:
// soon after the pointer settles, at once while moving between buttons, its shortcut in a key cap.

const DELAY = 350
// Moving to another button this soon after a tooltip went shows the next one at once.
const WARM = 600

type Tip = { text: string; key: string | null; rect: DOMRect }

/** "Hide Sidebar (⌃⌘S)" → the text and the shortcut; brackets without a key stay in the text. */
function parse(title: string): { text: string; key: string | null } {
  const m = /^(.*\S)\s*\(([^()]*)\)$/.exec(title)
  if (m && /[⌘⇧⌥⌃]|^(Esc|Space|Return)$/.test(m[2])) return { text: m[1], key: m[2] }
  return { text: title, key: null }
}

export function Tooltips() {
  const [tip, setTip] = useState<Tip | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const [left, setLeft] = useState(0)
  const [top, setTop] = useState(0)

  useEffect(() => {
    let current: Element | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let hiddenAt = 0

    const hide = () => {
      clearTimeout(timer)
      if (current) hiddenAt = Date.now()
      current = null
      setTip(null)
    }
    const over = (event: PointerEvent) => {
      const el = (event.target as Element).closest('button, [role=button]')
      if (el === current) return
      if (!el) return hide()
      // Take the title, so WebKit's tooltip doesn't show too; a changed title is taken again.
      const title = el.getAttribute('title')
      if (title) {
        el.setAttribute('data-tip', title)
        el.removeAttribute('title')
      }
      const text = el.getAttribute('data-tip')
      if (!text) return hide()
      const wasShowing = current !== null || Date.now() - hiddenAt < WARM
      clearTimeout(timer)
      current = el
      const show = () => current === el && setTip({ ...parse(text), rect: el.getBoundingClientRect() })
      if (wasShowing) show()
      else timer = setTimeout(show, DELAY)
    }
    const leave = (event: PointerEvent) => !event.relatedTarget && hide()
    window.addEventListener('pointerover', over)
    window.addEventListener('pointerout', leave)
    window.addEventListener('pointerdown', hide, true)
    window.addEventListener('wheel', hide, { passive: true })
    window.addEventListener('blur', hide)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerover', over)
      window.removeEventListener('pointerout', leave)
      window.removeEventListener('pointerdown', hide, true)
      window.removeEventListener('wheel', hide)
      window.removeEventListener('blur', hide)
    }
  }, [])

  // Centred under the button, kept inside the window; above it when there's no room below, as
  // for the space dots at the sidebar's foot.
  useLayoutEffect(() => {
    if (!tip || !box.current) return
    const { offsetWidth: width, offsetHeight: height } = box.current
    const centre = tip.rect.left + tip.rect.width / 2
    setLeft(Math.max(6, Math.min(centre - width / 2, window.innerWidth - width - 6)))
    setTop(tip.rect.bottom + 4 + height > window.innerHeight - 6 ? tip.rect.top - 4 - height : tip.rect.bottom + 4)
  }, [tip])

  if (!tip) return null
  return (
    <div ref={box} className={styles.tip} style={{ left, top }} role="tooltip">
      {tip.text}
      {tip.key && <kbd>{tip.key}</kbd>}
    </div>
  )
}
