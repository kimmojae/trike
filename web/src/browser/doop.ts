import { call, type FileContent } from '../bridge'

/** The canvas a repo names for itself, on a line of its AGENTS.md (else its CLAUDE.md) such as
    `Doop canvas: http://localhost:4300/c/aVycC0JSby`, which people and agents read too. Any
    Doop's address will do, a local one or doop.design. Trike only reads it. */
export async function repoCanvas(root: string): Promise<string | null> {
  for (const name of ['AGENTS.md', 'CLAUDE.md']) {
    const file = await call<FileContent>('readFile', `${root}/${name}`)
    const link = file?.kind === 'text' ? file.text.match(/^\s*[-*]?\s*Doop canvas:\s*<?(https?:\/\/[^\s>]+)/im)?.[1] : undefined
    if (link) return link
  }
  return null
}

// Design mode opens a folder's own canvas the first time: the one named like the folder, as
// canvases made for a repo are named after it. Run inside the Doop page, signed in, so Doop's
// own list of canvases answers. Nothing is opened when it can't answer or has no such canvas.
const findCanvas = `
  const response = await fetch('/api/canvases')
  if (!response.ok) return null
  const canvases = await response.json()
  const canvas = canvases.find((c) => typeof c.name === 'string' && c.name.toLowerCase() === name.toLowerCase())
  if (!canvas) return null
  location.assign('/c/' + encodeURIComponent(canvas.id))
  return canvas.id
`

/** Opens the canvas named `name` in the Doop page of the web view `key`, if there is one. */
export function openCanvasNamed(key: string, name: string) {
  return call<string | null>('browserRun', { key, script: findCanvas, args: { name } })
}

/** Whether `url` is a canvas of the Doop at `doop`, rather than its home or sign-in page. */
export function isCanvas(url: string, doop: string) {
  try {
    const u = new URL(url)
    return u.origin === new URL(doop).origin && /^\/c\/[^/]+/.test(u.pathname)
  } catch {
    return false
  }
}
