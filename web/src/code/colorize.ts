import type { Token } from './highlight'
import type { Reply, Request } from './highlight.worker'

/** What names the language: a file's path, or a Markdown code fence's info (```ts). */
type Source = { path: string } | { fence: string }

let worker: Worker | null = null
const pending = new Map<number, (reply: Reply) => void>()
let nextId = 1

function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL('./highlight.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<Reply>) => {
    pending.get(event.data.id)?.(event.data)
    if (event.data.done) pending.delete(event.data.id)
  }
  return worker
}

/** Starts the worker early, so its highlighter is ready before the first file opens. */
export function startColorizer() {
  getWorker()
}

// Code coloured lately, so going back to a file shows it coloured at once. It holds up to a few
// megabytes of code, the oldest going first: a count would let a few large files fill memory.
const cache = new Map<string, Token[][]>()
const CACHE_BUDGET = 3_000_000
let cachedLength = 0

const keyOf = (code: string, source: Source) =>
  'path' in source ? `${source.path}\0${code}` : `\`\`\`${source.fence}\0${code}`

export function cached(code: string, source: Source): Token[][] | null {
  return cache.get(keyOf(code, source)) ?? null
}

/** Coloured lines of `code`, or null when its language has no grammar. `onPart` gets the lines
    coloured so far as each part arrives, the first lines first, for a long file to show them.
    Once `signal` aborts (the file went off screen), the rest isn't coloured and it gives null. */
export async function colorize(
  code: string,
  source: Source,
  onPart?: (lines: Token[][]) => void,
  signal?: AbortSignal,
): Promise<Token[][] | null> {
  const key = keyOf(code, source)
  const hit = cache.get(key)
  if (hit) return hit
  const id = nextId++
  const lines: Token[][] = []
  const reply = await new Promise<Reply>((resolve) => {
    pending.set(id, (reply) => {
      if (reply.lines) {
        lines.splice(reply.start ?? 0, reply.lines.length, ...reply.lines)
        if (!reply.done) onPart?.(lines.slice())
      }
      if (reply.done) resolve(reply)
    })
    getWorker().postMessage({ id, code, ...source } satisfies Request)
    signal?.addEventListener('abort', () => {
      // Already all coloured: nothing left to stop.
      if (!pending.delete(id)) return
      getWorker().postMessage({ cancel: id } satisfies Request)
      resolve({ id, done: true, error: 'cancelled' })
    })
  })
  if (reply.error || !lines.length) return null
  if (key.length <= CACHE_BUDGET && !cache.has(key)) {
    cache.set(key, lines)
    cachedLength += key.length
    for (const old of cache.keys()) {
      if (cachedLength <= CACHE_BUDGET) break
      cache.delete(old)
      cachedLength -= old.length
    }
  }
  return lines
}
