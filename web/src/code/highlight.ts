import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import { bundledLanguages } from 'shiki/langs'
import { rexTheme } from './rexTheme'

/** One coloured run of text: [text, colour, font style bits (1 italic, 2 bold, 4 underline)]. */
export type Token = [string, string | undefined, number]

let highlighter: Promise<HighlighterCore> | null = null

// Shiki's fine-grained setup: the languages most files use load with the highlighter, the
// rest the first time a file needs them, each from its own chunk.
function getHighlighter() {
  highlighter ??= createHighlighterCore({
    themes: [rexTheme],
    langs: [
      bundledLanguages.typescript,
      bundledLanguages.tsx,
      bundledLanguages.javascript,
      bundledLanguages.swift,
      bundledLanguages.json,
      bundledLanguages.css,
      bundledLanguages.html,
      bundledLanguages.shellscript,
      bundledLanguages.markdown,
    ],
    engine: createJavaScriptRegexEngine(),
  })
  return highlighter
}

/** The lines of `code` as tokens. Throws when the language has no grammar. */
export async function highlight(code: string, lang: string): Promise<Token[][]> {
  const lines: Token[][] = []
  for await (const part of highlightInParts(code, lang, Infinity)) lines.push(...part)
  return lines
}

/** `code`'s lines as tokens in parts, the first `first` lines, then `rest` at a time, as VS Code
    colours what is on screen first: each part goes on from where the grammar left the last. */
export async function* highlightInParts(code: string, lang: string, first: number, rest = 500): AsyncGenerator<Token[][]> {
  const h = await getHighlighter()
  if (!h.getLoadedLanguages().includes(lang)) {
    const load = bundledLanguages[lang as keyof typeof bundledLanguages]
    if (!load) throw new Error(`no grammar for ${lang}`)
    await h.loadLanguage(load)
  }
  const lines = code.split('\n')
  let state: ReturnType<typeof h.getLastGrammarState> | undefined
  for (let start = 0, size = first; start < lines.length; start += size, size = rest) {
    const tokens = h.codeToTokensBase(lines.slice(start, start + size).join('\n'), { lang, theme: 'rex', grammarState: state })
    state = h.getLastGrammarState(tokens)
    yield tokens.map((line) => line.map((t): Token => [t.content, t.color, t.fontStyle ?? 0]))
  }
}
