import { highlight } from './highlight'
import { languageFor } from './languages'

// Colours code off the main thread, so a long file never freezes the window. It also picks
// the language, so the grammars are bundled with the worker alone.
self.onmessage = async (event: MessageEvent<{ id: number; code: string; path: string }>) => {
  const { id, code, path } = event.data
  const lang = languageFor(path)
  if (!lang) return self.postMessage({ id })
  try {
    self.postMessage({ id, lines: await highlight(code, lang) })
  } catch (error) {
    self.postMessage({ id, error: String(error) })
  }
}
