import MarkdownIt from 'markdown-it'
import anchor from 'markdown-it-anchor'
import footnote from 'markdown-it-footnote'
import { tasklist } from '@mdit/plugin-tasklist'
import DOMPurify from 'dompurify'

export type Heading = { level: number; id: string; text: string }

// GitHub's heading ids: lower case, punctuation dropped, spaces as hyphens. Letters of any
// script stay, so `## 설치` is `#설치` like on GitHub.
function slugify(text: string) {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
}

const md = new MarkdownIt({ html: true, linkify: true })
  .use(anchor, { slugify, tabIndex: false })
  .use(footnote)
  .use(tasklist, { label: false })

// The folder of the document being cleaned, for the hook below. Set around each call.
let baseDir = ''

// Relative images are files beside the document; the shell serves them as trike://file/….
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName !== 'IMG') return
  const src = node.getAttribute('src')
  if (!src || /^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('//')) return
  const dir = baseDir.split('/').map(encodeURIComponent).join('/')
  const path = new URL(src, `file://${dir}/`).pathname
  node.setAttribute('src', `trike://file${path}`)
})

/** The document at `path` as clean HTML, with the headings for its table of contents. */
export function renderMarkdown(source: string, path: string): { html: string; headings: Heading[] } {
  const tokens = md.parse(source, {})
  const headings: Heading[] = []
  tokens.forEach((token, i) => {
    const id = token.attrGet('id')
    if (token.type === 'heading_open' && id) {
      const text = (tokens[i + 1].children ?? [])
        .filter((t) => t.type === 'text' || t.type === 'code_inline')
        .map((t) => t.content)
        .join('')
      headings.push({ level: Number(token.tag.slice(1)), id: String(id), text })
    }
  })
  baseDir = path.slice(0, path.lastIndexOf('/'))
  // The source may hold any HTML; keep what a document needs and drop scripts and handlers.
  const html = DOMPurify.sanitize(md.renderer.render(tokens, md.options, {}))
  return { html, headings }
}
