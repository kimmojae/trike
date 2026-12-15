import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { call } from '../bridge'
import type { Token } from '../code/highlight'
import { cached, colorize } from '../code/colorize'
import { renderMarkdown } from './render'
import { renderDiagram } from './diagram'
import { renderMath } from './math'
import styles from './MarkdownView.module.css'

/** A Markdown document rendered, with its table of contents on the right. */
export function MarkdownView({ path, text, onOpenFile, toc: withToc = true, onTask }: {
  path: string
  text: string
  onOpenFile: (path: string) => void
  /** The table of contents on the right; off beside the editor, where there's no room. */
  toc?: boolean
  /** Ticks a task some other way than in the file, as beside the editor, in its text. */
  onTask?: (line: number, checked: boolean) => void
}) {
  const { html, headings } = useMemo(() => renderMarkdown(text, path), [text, path])
  const scroller = useRef<HTMLDivElement>(null)
  const article = useRef<HTMLElement>(null)
  const [current, setCurrent] = useState<string | null>(null)

  // The HTML goes in once per document; then its code blocks are coloured by the worker, and
  // its diagrams and math drawn, each in place of its source once it is ready.
  useLayoutEffect(() => {
    const el = article.current!
    el.innerHTML = html
    let live = true
    const font = getComputedStyle(el).fontFamily
    el.querySelectorAll<HTMLElement>('pre > code.language-mermaid').forEach((code) => {
      const pre = code.parentElement!
      renderDiagram(code.textContent ?? '', font).then(
        (svg) => {
          if (!live) return
          const figure = document.createElement('div')
          figure.className = styles.diagram
          figure.innerHTML = svg
          pre.replaceWith(figure)
        },
        // A diagram that can't be drawn stays as its source, with why below it.
        (error) => {
          if (!live) return
          const note = document.createElement('p')
          note.className = styles.diagramError
          note.textContent = `Can’t draw this diagram: ${error instanceof Error ? error.message : String(error)}`
          pre.after(note)
        },
      )
    })
    el.querySelectorAll<HTMLElement>('.math[data-tex]').forEach((node) => {
      renderMath(node.dataset.tex ?? '', node.dataset.display === 'true').then(
        (math) => live && (node.innerHTML = math),
        (error) => {
          if (!live) return
          node.classList.add(styles.mathError)
          node.title = error instanceof Error ? error.message : String(error)
        },
      )
    })
    el.querySelectorAll<HTMLElement>('pre > code[class^="language-"]:not(.language-mermaid)').forEach((code) => {
      const fence = code.className.slice('language-'.length)
      const source = (code.textContent ?? '').replace(/\n$/, '')
      const hit = cached(source, { fence })
      if (hit) paint(code, hit)
      else colorize(source, { fence }).then((lines) => live && lines && paint(code, lines))
    })
    return () => {
      live = false
    }
  }, [html])

  // The heading being read: the last one scrolled up to the top of the view.
  useEffect(() => {
    const view = scroller.current!
    const update = () => {
      const top = view.getBoundingClientRect().top + 24
      let next: string | null = headings[0]?.id ?? null
      if (view.scrollTop + view.clientHeight >= view.scrollHeight - 2) next = headings.at(-1)?.id ?? null
      else
        for (const h of headings) {
          const el = document.getElementById(h.id)
          if (el && el.getBoundingClientRect().top <= top) next = h.id
        }
      setCurrent(next)
    }
    update()
    view.addEventListener('scroll', update, { passive: true })
    return () => view.removeEventListener('scroll', update)
  }, [headings])

  // A task's checkbox ticks it in the file (`- [ ]` becomes `- [x]`); the preview then shows the
  // file as it is now. If the file has changed under it, the box goes back.
  // Links never move the page: anchors scroll, web links open in the browser, files open here.
  const onClick = (event: MouseEvent) => {
    const box = event.target as HTMLInputElement
    if (box.matches?.('input[type="checkbox"][data-line]')) {
      const checked = box.checked
      if (onTask) onTask(Number(box.dataset.line), checked)
      else call('setTask', { path, line: Number(box.dataset.line), checked }).catch(() => (box.checked = !checked))
      return
    }
    const link = (event.target as Element).closest('a')
    const href = link?.getAttribute('href')
    if (!href) return
    event.preventDefault()
    if (href.startsWith('#')) return scrollTo(decodeURIComponent(href.slice(1)))
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return void call('openURL', href)
    const dir = path.slice(0, path.lastIndexOf('/')).split('/').map(encodeURIComponent).join('/')
    onOpenFile(decodeURIComponent(new URL(href, `file://${dir}/`).pathname))
  }

  const top = Math.min(...headings.map((h) => h.level))
  const toc = headings.filter((h) => h.level <= top + 2)

  return (
    <div className={styles.root}>
      <div className={styles.view}>
        <div className={styles.scroller} ref={scroller}>
          <article className={styles.article} ref={article} onClick={onClick} data-find />
        </div>
        {withToc && toc.length > 1 && (
          <nav className={styles.toc}>
            <div className={styles.tocTitle}>Contents</div>
            {toc.map((h) => (
              <button
                key={h.id}
                className={h.id === current ? `${styles.tocItem} ${styles.on}` : styles.tocItem}
                style={{ paddingLeft: 10 + (h.level - top) * 12 }}
                title={h.text}
                onClick={() => scrollTo(h.id)}
              >
                {h.text}
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  )
}

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ block: 'start' })
}

function paint(code: HTMLElement, lines: Token[][]) {
  const nodes: Node[] = []
  lines.forEach((line, i) => {
    if (i > 0) nodes.push(document.createTextNode('\n'))
    for (const [text, color, font] of line) {
      const span = document.createElement('span')
      span.textContent = text
      if (color) span.style.color = color
      if (font & 1) span.style.fontStyle = 'italic'
      if (font & 2) span.style.fontWeight = '600'
      if (font & 4) span.style.textDecoration = 'underline'
      nodes.push(span)
    }
  })
  code.replaceChildren(...nodes)
}
