import type { Token } from './highlight'

type Reply = { id: number; lines?: Token[][]; error?: string }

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

// Coloured files seen lately, so going back to one shows it coloured at once.
const cache = new Map<string, Token[][]>()
const CACHE_SIZE = 40

export function cached(code: string, path: string): Token[][] | null {
  return cache.get(`${path}\0${code}`) ?? null
}

/** Coloured lines for the file at `path`, or null when its language has no grammar. */
export async function colorize(code: string, path: string): Promise<Token[][] | null> {
  const key = `${path}\0${code}`
  const hit = cache.get(key)
  if (hit) return hit
  const id = nextId++
  const reply = await new Promise<Reply>((resolve) => {
    pending.set(id, resolve)
    getWorker().postMessage({ id, code, path })
  })
  if (!reply.lines) return null
  cache.set(key, reply.lines)
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!)
  return reply.lines
}
