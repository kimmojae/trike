// The bridge to the Swift shell. `call` asks Swift and waits for the answer; Swift sends
// events with `window.trike.emit(type, payload)`. In a plain browser (no Swift), `call`
// answers from a stand-in so the UI can be built with `npm run dev` alone.

import { useEffect, useRef, useState } from 'react'
import { coalesce } from './coalesce'
import { inside } from './paths'

export type Theme = { id: string; name: string; appearance: string; css: Record<string, string> }

/** What the Settings window shows: every Rex theme, the one picked for each appearance (null
    follows Rex) and Rex's own; the editors and the one used; the default app for Markdown. */
export type Settings = {
  theme: Theme | null
  themes: Theme[]
  dark: boolean
  /** Light, dark, or following macOS (Themes › Appearance, ⌥⌘L). */
  appearance: 'auto' | 'light' | 'dark'
  chosen: { light: string | null; dark: string | null }
  rex: { light: string | null; dark: string | null }
  editors: { id: string; name: string; path: string }[]
  /** The editor the Open in button uses. */
  editor: string | null
  /** Markdown files open in Trike from Finder. */
  markdownDefault: boolean
  /** /usr/local/bin/trike leads to this Trike. */
  commandInstalled: boolean
  /** Trike opens when the user logs in. */
  openAtLogin: boolean
  /** Long lines of code and diffs wrap (⌥Z). */
  wrap: boolean
  /** The spaces besides Default, each holding the open items inside its folder. */
  spaces: Space[]
  /** The space of the open items in no other's folder; null once removed. */
  defaultSpace: DefaultSpace | null
  home: string
  /** Doop's address as typed, kept while Doop is off. */
  doop: string | null
  doopOn: boolean
  /** Show in Rex is turned on (it works only with Rex installed). */
  rexOn: boolean
  rexInstalled: boolean
  /** Rex's icon, read from the app installed (a data URL), or null. */
  rexIcon: string | null
  /** Trike's version, under its name in the sidebar. */
  version: string | null
}

/** A space of the sidebar, as Arc's: its name and the folder whose items it holds. */
type Space = { name: string; folder: string; icon: string }

/** Default: the space of the open items in no other's folder. Its icon is an SF Symbol's name,
    or `trike` for Trike's mark. */
type DefaultSpace = { name: string; icon: string }

/** Something opened in the window: a folder (a repo when it has a branch) or a single file. */
export type Item = { path: string; kind: 'folder' | 'file'; branch: string | null }

/** One entry of a folder, from `listFolder`. */
export type Entry = { name: string; path: string; dir: boolean }

/** Changed and ignored paths of a repo by absolute path, from `gitStatus`. */
export type GitStatus = Record<string, 'modified' | 'added' | 'deleted' | 'ignored'>

/** One changed file against HEAD, from `gitChanges`. */
export type Change = { path: string; status: 'modified' | 'added' | 'deleted' | 'renamed'; added: number; removed: number }

/** What changed in a repo against HEAD: the files and one patch of them, paths relative to `top`. */
export type Changes = { top: string; files: Change[]; patch: string }

/** A port a program running in the open folder listens on, such as a dev server, from `devPorts`. */
export type DevPort = { port: number; name: string }

/** A repo's branches for its branch menu, from `branches`: the one checked out, the local ones
    that could be (latest first), and its other worktrees. */
export type BranchList = { current: string | null; local: string[]; worktrees: { path: string; branch: string | null }[] }

/** An item of the main menu, from `commands`, run with `runCommand`. */
export type MenuCommand = { id: string; title: string; menu: string; key: string }

/** Where a folder's browser is, sent as the page in it moves. */
export type BrowserState = {
  key: string
  url: string | null
  title: string | null
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  error: string | null
  /** The page's icon, as a data URL; null while there is none. */
  icon: string | null
}

export type State = {
  items: Item[]
  selected: string | null
  /** The system's recent items that still exist, newest first. */
  recents: Omit<Item, 'branch'>[]
  home: string
  /** Code editors installed, in the order "Open in" offers them. */
  editors: { id: string; name: string; path: string }[]
  /** The editor "Open in" uses: the one opened with last. */
  editor: string | null
  theme: Theme | null
  /** Rex's terminal font family. */
  codeFont: string | null
  /** Doop's address, set in Settings: the Design mode shows it. */
  doop: string | null
  /** Whether DoopBox, which runs Doop locally, is installed. */
  doopBox: boolean
  /** Long lines of code and diffs wrap (⌥Z). */
  wrap: boolean
  /** The spaces besides Default, each holding the open items inside its folder. */
  spaces: Space[]
  /** The space of the open items in no other's folder; null once removed. */
  defaultSpace: DefaultSpace | null
  /** Web addresses that arrived before the page was ready (in `hello` only). */
  openWeb?: string[]
  /** The page's zoom, ⌘+ and ⌘- (in `hello` only; then the `zoom` event). */
  zoom?: number
  /** The window is in full screen, without traffic lights (in `hello` only; then `fullScreen`). */
  fullScreen?: boolean
}

export type FileContent =
  | { kind: 'text'; size: number; text: string }
  | { kind: 'binary' | 'tooLarge' | 'folder' | 'missing'; size: number }

/** The window before the shell's first answer: nothing open, nothing set. */
export const blankState: State = {
  items: [],
  selected: null,
  recents: [],
  home: '',
  editors: [],
  editor: null,
  theme: null,
  codeFont: null,
  doop: null,
  doopBox: false,
  wrap: false,
  spaces: [],
  defaultSpace: { name: 'Default', icon: 'trike' },
}

export type Events = {
  state: State
  theme: Theme | null
  toggleSidebar: null
  /** ⌃1–9: the sidebar's space at this place, Default first. */
  goToSpace: number
  /** Settings opened at a page, such as spaces (the sidebar's spaces menu). */
  openPage: string
  /** The fingers touched the trackpad to scroll, or lifted (TrikeWebView). */
  swipe: 'began' | 'ended'
  closeTab: null
  /** Where files from another app are dragged over the page; null once they leave or drop. */
  dropOver: { x: number; y: number } | null
  /** Files from another app dropped on the page, and where. */
  dropFiles: { paths: string[]; x: number; y: number }
  browser: BrowserState
  quickOpen: null
  /** ⌃R: the folders and files opened lately. */
  openRecent: null
  /** ⇧⌘P: the palette, listing the menu's commands. */
  commandPalette: null
  /** ⌘E: read ↔ edit a Markdown file, rendered ↔ source for HTML and SVG. */
  toggleView: null
  zoom: number
  /** ⌘+ (1), ⌘- (-1) or ⌘0 (0): the page makes the text larger, or asks for the whole zoomed. */
  zoomKey: number
  fullScreen: boolean
  /** ⇧⌘↩: focus mode on or off. */
  focus: null
  /** Paths that changed under an open item (FSEvents, a moment after they settle). With `all`,
      the window was away while too much changed to list: anything under the item may have. */
  fsChanged: { item: string; paths: string[]; all?: boolean; git?: boolean }
  /** Edit › Find (⌘F), Find Next (⌘G), Find Previous (⇧⌘G). */
  find: 'open' | 'next' | 'previous'
  /** A web address handed to Trike (from Rex, say), for the browser or Design mode. */
  openWeb: string
  /** A tree edit from the right-click menu (with its path), File › New (⌘N, ⇧⌘N) or the tree's
      header (without). */
  treeEdit: { action: 'newFile' | 'newFolder' | 'rename' | 'duplicate' | 'trash' | 'refresh'; path?: string }
  /** Edit › Find in Folder (⇧⌘F). */
  findInFolder: null
  /** A path inside an open folder, opened again (from Rex, say): shown in the folder's tree. */
  reveal: { root: string; path: string; folder: boolean }
  /** The Settings window's state, again after a pick or a change of appearance. */
  settings: Settings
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

/** Whether a file change touches the file at `path`. */
export const touches = ({ item, paths, all }: Events['fsChanged'], path: string) =>
  all ? inside(path, item) : paths.includes(path)

/** `fn` on each `type` event while the component is there, the latest `fn` each time, so it is
    listened for once. */
export function useBridgeEvent<K extends keyof Events>(type: K, fn: Handler<Events[K]>) {
  const latest = useRef(fn)
  latest.current = fn
  useEffect(() => on(type, (payload) => latest.current(payload)), [type])
}

/** What the shell answers `name` with for `arg`: null while `arg` is, and until it has answered
    again each time `arg` changes. With `stale`, it asks again when files change in a way
    `stale` says touch the answer, once more after a burst rather than for each change. An answer
    `same` says matches the one before keeps that one, so nothing showing it renders again. */
export function useCall<T>(
  name: string,
  arg: string | null,
  stale?: (change: Events['fsChanged']) => boolean,
  same?: (before: T, after: T) => boolean,
): T | null {
  const [value, setValue] = useState<T | null>(null)
  useEffect(() => {
    setValue(null)
    if (!arg) return
    let live = true
    const read = coalesce(() =>
      call<T | null>(name, arg).then((v) => live && setValue((before) => (before !== null && v !== null && same?.(before, v) ? before : v))),
    )
    read()
    const off = stale && on('fsChanged', (change) => stale(change) && read())
    return () => {
      live = false
      off?.()
    }
  }, [name, arg])
  return value
}

/** Why something failed, as a line to show: a call the shell turned down, or anything else. */
export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

async function standIn(name: string): Promise<unknown> {
  switch (name) {
    case 'hello':
      return {
        ...blankState,
        items: [{ path: '/example/App.tsx', kind: 'file', branch: null }],
        selected: '/example/App.tsx',
        home: '/example',
      } satisfies State
    case 'commands':
      return [
        { id: '1.1', title: 'Go to File', menu: 'File', key: '⌘P' },
        { id: '3.2', title: 'Read / Edit', menu: 'View', key: '⌘E' },
        { id: '3.3', title: 'Focus', menu: 'View', key: '⇧⌘↩' },
        { id: '3.4', title: 'Switch Light and Dark', menu: 'View', key: '⌥⌘L' },
        { id: '0.1', title: 'Make Default for Markdown', menu: 'Trike', key: '' },
      ] satisfies MenuCommand[]
    case 'readFile':
      return { kind: 'text', size: 0, text: "import { useState } from 'react'\n\n// A sample shown in a plain browser.\nexport function Counter() {\n  const [n, setN] = useState(0)\n  return <button onClick={() => setN(n + 1)}>{n}</button>\n}\n" } satisfies FileContent
    default:
      return null
  }
}
