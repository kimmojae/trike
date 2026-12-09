// ```mermaid blocks are drawn by pele (Obsidian, MIT, https://pele.run): Mermaid's syntax with
// its own renderer, many times smaller and faster than mermaid.js, coloured by CSS variables
// (--pele-*, set from the Rex theme in MarkdownView.module.css) so a theme change needs no
// redraw. It loads, a diagram type at a time, only when a document has one.

type Pele = typeof import('pele/lazy')

let pele: Promise<Pele> | undefined
let count = 0

/** The SVG of a diagram, or throws with pele's message when the source can't be drawn. */
export async function renderDiagram(source: string, fontFamily: string): Promise<string> {
  const engine = await (pele ??= import('pele/lazy'))
  const { svg } = await engine.renderAsync(source, {
    // Several diagrams on a page keep their ids apart.
    idPrefix: `trike-pele-${count++}-`,
    fontFamily,
    // A document is someone else's text: no pictures fetched from inside a diagram.
    images: false,
    linkRel: 'noopener noreferrer',
  })
  return svg
}
