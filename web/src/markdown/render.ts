import MarkdownIt from 'markdown-it'
import anchor from 'markdown-it-anchor'
import footnote from 'markdown-it-footnote'
import { tasklist } from '@mdit/plugin-tasklist'
import { alert } from '@mdit/plugin-alert'
import { tex } from '@mdit/plugin-tex'
import { full as emoji } from 'markdown-it-emoji'
import { parse as parseYaml } from 'yaml'
import DOMPurify from 'dompurify'
import { parentOf } from '../paths'
import { mathPlaceholder } from './math'

type Heading = { level: number; id: string; text: string }

// GitHub's heading ids: lower case, punctuation dropped, spaces as hyphens. Letters of any
// script stay, so `## 설치` is `#설치` like on GitHub.
function slugify(text: string) {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
}

// Documents are drawn as GitHub draws them, so a README looks here as it will there: GitHub's
// alerts (> [!NOTE] and the four others), :emoji: codes, and $…$ / $$…$$ / ```math math, which
// is left as a placeholder for KaTeX to draw (MarkdownView). A $ before a space, as in money,
// isn't math.
const md = new MarkdownIt({ html: true, linkify: true })
  .use(anchor, { slugify, tabIndex: false })
  .use(footnote)
  .use(tasklist, { label: false, disabled: false })
  .use(alert, {
    titleRenderer: (tokens, i) => {
      const name = tokens[i].markup
      return `<p class="markdown-alert-title"><span class="markdown-alert-icon"></span>${name[0].toUpperCase()}${name.slice(1)}</p>\n`
    },
  })
  .use(emoji)
  .use(tex, { delimiters: 'dollars', mathFence: true, render: (content, display) => mathPlaceholder(content, display) })

// YAML front matter (`---` lines at the very top) shows as GitHub shows it: a table of its keys
// and values, rather than as a rule and a paragraph.
const FRONT_MATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/

function escape(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** A value of the front matter as a table cell: lists and maps as tables of their own. */
function cell(value: unknown): string {
  if (Array.isArray(value)) return `<table><tbody><tr>${value.map((v) => `<td>${cell(v)}</td>`).join('')}</tr></tbody></table>`
  if (value && typeof value === 'object') return table(value as Record<string, unknown>)
  if (value instanceof Date) return escape(value.toISOString().slice(0, 10))
  return value === null || value === undefined ? '' : escape(String(value))
}

function table(data: Record<string, unknown>) {
  const keys = Object.keys(data)
  return `<table><thead><tr>${keys.map((k) => `<th>${escape(k)}</th>`).join('')}</tr></thead><tbody><tr>${keys
    .map((k) => `<td>${cell(data[k])}</td>`)
    .join('')}</tr></tbody></table>`
}

/** The source without its front matter, the front matter as a table, and how many lines it
    took, when it has some. */
function frontMatter(source: string): { body: string; table: string; lines: number } {
  const match = FRONT_MATTER.exec(source)
  const none = { body: source, table: '', lines: 0 }
  if (!match) return none
  try {
    const data = parseYaml(match[1])
    if (!data || typeof data !== 'object' || Array.isArray(data)) return none
    return {
      body: source.slice(match[0].length),
      table: `<div class="front-matter">${table(data as Record<string, unknown>)}</div>`,
      lines: match[0].split('\n').length - 1,
    }
  } catch {
    // Not YAML after all: the document as it is.
    return none
  }
}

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
  const { body, table, lines } = frontMatter(source)
  const tokens = md.parse(body, {})
  const headings: Heading[] = []
  tokens.forEach((token, i) => {
    // A task's checkbox knows its line in the file, so a click can tick it there.
    const box = token.type === 'inline' && token.map ? token.children?.find((t) => t.type === 'checkbox_input') : undefined
    if (box) box.attrSet('data-line', String(token.map![0] + lines))
    const id = token.attrGet('id')
    if (token.type === 'heading_open' && id) {
      const text = (tokens[i + 1].children ?? [])
        .filter((t) => t.type === 'text' || t.type === 'code_inline')
        .map((t) => t.content)
        .join('')
      headings.push({ level: Number(token.tag.slice(1)), id: String(id), text })
    }
  })
  baseDir = parentOf(path)
  // The source may hold any HTML; keep what a document needs and drop scripts and handlers.
  const html = DOMPurify.sanitize(table + md.renderer.render(tokens, md.options, {}))
  return { html, headings }
}
