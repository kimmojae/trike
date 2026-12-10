import { useEffect, useRef, useState } from 'react'
import { on } from '../bridge'
import { nameOf } from '../sidebar/Sidebar'
import { useStored } from '../useStored'
import { toURL, useBrowser } from './useBrowser'
import { isCanvas, openCanvasNamed, repoCanvas } from './doop'

const originOf = (url: string) => {
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

/** The Design mode of the folder at `root`: its Doop canvas in a web view of its own beside the
    browser's. There is a Doop only once its address is set in Settings (`setting`), so only those
    who use Doop see the mode; then the canvas the repo names in its AGENTS.md, else the one it
    showed last, else the one named like the folder, opens. `wanted` is the folder being in
    Design mode, which it can be only with a Doop. */
export function useDesign(root: string | null, wanted: boolean, setting: string | null) {
  // The canvas each repo names, read when the folder is shown and again when the file changes.
  const [named, setNamed] = useState<Record<string, string | null>>({})
  useEffect(() => {
    if (!root || root in named) return
    repoCanvas(root).then((link) => setNamed((all) => ({ ...all, [root]: link })))
  }, [root, named])
  useEffect(
    () =>
      on('fsChanged', ({ item, paths }) => {
        if (paths.some((p) => p === `${item}/AGENTS.md` || p === `${item}/CLAUDE.md`))
          setNamed((all) => Object.fromEntries(Object.entries(all).filter(([r]) => r !== item)))
      }),
    [],
  )

  const doop = setting ? (root && named[root] && originOf(named[root]!)) || toURL(setting) : null
  const active = wanted && !!doop
  const key = root ? `design:${root}` : null
  const browser = useBrowser(key, active)

  // The canvas shown is the folder's from now on; only canvases count, anything else is looked
  // up again.
  const [shown, setShown] = useStored<Record<string, string>>('design', {}, {
    parse: (saved) =>
      Object.fromEntries(
        Object.entries(JSON.parse(saved) as Record<string, string>).filter(([, url]) => /^https?:\/\/[^/]+\/c\/[^/]+/.test(url)),
      ),
  })
  useEffect(() => {
    const url = browser.state?.url
    if (!root || !url || !doop || !isCanvas(url, doop)) return
    setShown((all) => (all[root] === url ? all : { ...all, [root]: url }))
  }, [root, doop, browser.state?.url])

  // A folder with no canvas yet opens the one named like it, once its Doop page has loaded (and
  // again after signing in, when the page has moved on).
  const tried = useRef<Record<string, string>>({})
  useEffect(() => {
    const url = browser.state?.url
    if (!root || !key || !doop || !url || browser.state?.loading || shown[root] || named[root]) return
    if (!url.startsWith(new URL(doop).origin) || isCanvas(url, doop) || tried.current[root] === url) return
    tried.current[root] = url
    openCanvasNamed(key, nameOf(root))
  }, [root, key, doop, browser.state?.url, browser.state?.loading, shown, named])

  return {
    /** Doop's origin, or null without one. */
    doop,
    active,
    key,
    /** Where the web view starts. */
    home: root && doop ? (named[root] ?? shown[root] ?? doop) : null,
    /** The repo's AGENTS.md has been read, so `home` is settled. */
    ready: !!root && root in named,
    state: browser.state,
    go: browser.go,
  }
}
