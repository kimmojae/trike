// The bridge to the Swift shell. `call` asks Swift and waits for the answer; Swift sends
// events with `window.trike.emit(type, payload)`. In a plain browser (no Swift), `call`
// answers from a stand-in so the UI can be built with `npm run dev` alone.

export type Theme = { id: string; name: string; appearance: string; css: Record<string, string> }

export type State = {
  items: string[]
  selected: string | null
  theme: Theme | null
}

type Events = {
  state: State
  theme: Theme | null
  toggleSidebar: null
}

type Handler<T> = (payload: T) => void

declare global {
  interface Window {
    webkit?: { messageHandlers: { trike?: { postMessage(message: unknown): Promise<unknown> } } }
    trike: { emit(type: string, payload: unknown): void }
  }
}

const listeners = new Map<string, Set<Handler<any>>>()

window.trike = {
  emit(type, payload) {
    listeners.get(type)?.forEach((fn) => fn(payload))
  },
}

export function on<K extends keyof Events>(type: K, fn: Handler<Events[K]>): () => void {
  let set = listeners.get(type)
  if (!set) listeners.set(type, (set = new Set()))
  set.add(fn)
  return () => set.delete(fn)
}

export function call<T>(name: string, args: unknown = null): Promise<T> {
  const handler = window.webkit?.messageHandlers.trike
  if (!handler) return standIn(name) as Promise<T>
  return handler.postMessage({ name, args }) as Promise<T>
}

export const inShell = !!window.webkit?.messageHandlers.trike

async function standIn(name: string): Promise<unknown> {
  switch (name) {
    case 'hello':
      return { items: ['~/Dev/example'], selected: '~/Dev/example', theme: null } satisfies State
    case 'ping':
      return 'pong (브라우저)'
    default:
      return null
  }
}
