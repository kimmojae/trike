// $…$ and $$…$$ math is drawn by KaTeX, as in hurry-ui's Markdown (the `ai` repo): the
// renderer leaves a placeholder with the source, and KaTeX and its stylesheet load, once, the
// first time a document has math.

type Katex = typeof import('katex').default

let katex: Promise<Katex> | undefined

/** KaTeX, with its stylesheet, loaded the first time it's asked for. */
function load() {
  return (katex ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => m.default))
}

/** The HTML of `source` as math, or throws with KaTeX's message when it isn't valid. */
export async function renderMath(source: string, display: boolean): Promise<string> {
  const engine = await load()
  // A document is someone else's text: no \href, \url or \htmlClass.
  return engine.renderToString(source, { displayMode: display, throwOnError: true, trust: false, maxExpand: 1000, output: 'htmlAndMathml' })
}

/** The placeholder the Markdown renderer leaves for math, with the source showing until it's drawn. */
export function mathPlaceholder(source: string, display: boolean) {
  const escaped = source.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  return display
    ? `<div class="math" data-display="true" data-tex="${escaped}">$$${escaped}$$</div>`
    : `<span class="math" data-tex="${escaped}">$${escaped}$</span>`
}
