import { highlight } from './highlight'
import { languageFor, languageForFence } from './languages'

export type Request = { id: number; code: string } & ({ path: string } | { fence: string })

// Colours code off the main thread, so a long file never freezes the window. It also picks
// the language, so the grammars are bundled with the worker alone.
self.onmessage = async (event: MessageEvent<Request>) => {
  const { id, code } = event.data
  const lang = 'path' in event.data ? languageFor(event.data.path) : languageForFence(event.data.fence)
  if (!lang) return self.postMessage({ id })
  try {
    self.postMessage({ id, lines: await highlight(code, lang) })
  } catch (error) {
    self.postMessage({ id, error: String(error) })
  }
}
