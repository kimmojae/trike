import { highlight, highlightInParts } from './highlight'
import { languageFor, languageForFence } from './languages'
import { warmups } from './warmup'

export type Request = ({ id: number; code: string } & ({ path: string } | { fence: string })) | { cancel: number }
/** A part of the lines, from `start`; `done` on the last. No lines: no grammar for it. */
export type Reply = { id: number; start?: number; lines?: import('./highlight').Token[][]; done: boolean; error?: string }

// The lines coloured first, about a screen and a half, then the rest in parts.
const FIRST = 150

// Colours code off the main thread, so a long file never freezes the window. It also picks
// the language, so the grammars are bundled with the worker alone. A file's first lines come
// back first; the rest follow a part at a time, with a pause between so another request (a
// file opened meanwhile) goes in between.
// Requests whose file went off screen: their remaining parts are skipped.
const cancelled = new Set<number>()

self.onmessage = async (event: MessageEvent<Request>) => {
  if ('cancel' in event.data) return void cancelled.add(event.data.cancel)
  const { id, code } = event.data
  const post = (reply: Reply) => self.postMessage(reply)
  const lang = 'path' in event.data ? languageFor(event.data.path) : languageForFence(event.data.fence)
  if (!lang) return post({ id, done: true })
  try {
    let start = 0
    for await (const lines of highlightInParts(code, lang, FIRST)) {
      post({ id, start, lines, done: false })
      start += lines.length
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (cancelled.delete(id)) return
    }
    post({ id, done: true })
  } catch (error) {
    post({ id, done: true, error: String(error) })
  }
}

// Each language coloured once in the background, one at a time with a pause between, so a file
// opened meanwhile goes first.
;(async () => {
  for (const [lang, code] of warmups) {
    await new Promise((resolve) => setTimeout(resolve, 30))
    await highlight(code, lang).catch(() => {})
  }
})()
