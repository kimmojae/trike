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
  const h = await getHighlighter()
  if (!h.getLoadedLanguages().includes(lang)) {
    const load = bundledLanguages[lang as keyof typeof bundledLanguages]
    if (!load) throw new Error(`no grammar for ${lang}`)
    await h.loadLanguage(load)
  }
  return h
    .codeToTokensBase(code, { lang, theme: 'rex' })
    .map((line) => line.map((t): Token => [t.content, t.color, t.fontStyle ?? 0]))
}
