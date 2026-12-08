import type { Token } from './highlight'
import type { Request } from './highlight.worker'

type Reply = { id: number; lines?: Token[][]; error?: string }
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
    pending.delete(event.data.id)
  }
  return worker
}

/** Starts the worker early, so its highlighter is ready before the first file opens. */
export function startColorizer() {
  getWorker()
}

// Code coloured lately, so going back to a file shows it coloured at once.
const cache = new Map<string, Token[][]>()
const CACHE_SIZE = 40

const keyOf = (code: string, source: Source) =>
  'path' in source ? `${source.path}\0${code}` : `\`\`\`${source.fence}\0${code}`

export function cached(code: string, source: Source): Token[][] | null {
  return cache.get(keyOf(code, source)) ?? null
}

/** Coloured lines of `code`, or null when its language has no grammar. */
export async function colorize(code: string, source: Source): Promise<Token[][] | null> {
  const key = keyOf(code, source)
  const hit = cache.get(key)
  if (hit) return hit
  const id = nextId++
  const reply = await new Promise<Reply>((resolve) => {
    pending.set(id, resolve)
    getWorker().postMessage({ id, code, ...source } satisfies Request)
  })
  if (!reply.lines) return null
  cache.set(key, reply.lines)
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!)
  return reply.lines
}
