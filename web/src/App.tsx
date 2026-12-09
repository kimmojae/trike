import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { call, on, type State } from './bridge'
import { FilePane, isRendered, type View } from './FilePane'
import { nameOf, Sidebar, type TreeState } from './sidebar/Sidebar'
import { Tabs } from './Tabs'
import { SFSymbol } from './SFSymbol'
import {
  Code as CodeIcon,
  Columns2 as SplitIcon,
  ExternalLink as ExternalIcon,
  Eye as EyeIcon,
  File as FileIcon,
  GitBranch as BranchIcon,
  Globe as GlobeIcon,
  Palette as DesignIcon,
  Rows2 as UnifiedIcon,
} from 'lucide-react'
import { QuickOpen } from './QuickOpen'
import { Empty } from './Empty'
import { ChangeList, Stat } from './changes/ChangeList'
import type { DiffStyle } from './changes/DiffView'
import { useChanges } from './changes/useChanges'
import { BrowserBar, BrowserPage, BrowserTabs } from './browser/Browser'
import { useTabs } from './browser/useTabs'
import browserStyles from './browser/Browser.module.css'
import { toURL, useBrowser } from './browser/useBrowser'
import { isCanvas, openCanvasNamed, repoCanvas } from './browser/doop'
import { FolderSearch } from './search/FolderSearch'
import type { FindQuery } from './find/FindBar'
import { applyTheme } from './theme'
import styles from './App.module.css'

const SIDEBAR_WIDTH = 268
const SIDEBAR_MIN = 200
const SIDEBAR_MAX = 480

function storedSidebarWidth() {
  try {
    const width = Number(localStorage.getItem('sidebarWidth'))
    return width >= SIDEBAR_MIN && width <= SIDEBAR_MAX ? width : SIDEBAR_WIDTH
  } catch {
    return SIDEBAR_WIDTH
  }
}

function storedSidebarOpen() {
  try {
    return localStorage.getItem('sidebarOpen') !== 'false'
  } catch {
    return true
  }
}

const emptyTree: TreeState = { expanded: new Set(), tabs: [], preview: null, file: null, recent: [] }

// Each folder's tree (its tabs, open folders, the file shown) and mode carry over to the next
// launch, as the open items do in the shell.
function storedTrees(): Record<string, TreeState> {
  try {
    const saved = JSON.parse(localStorage.getItem('trees') ?? '{}') as Record<string, Omit<TreeState, 'expanded'> & { expanded: string[] }>
    return Object.fromEntries(Object.entries(saved).map(([root, t]) => [root, { ...t, expanded: new Set(t.expanded) }]))
  } catch {
    return {}
  }
}

const originOf = (url: string) => {
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

// The Doop canvas each folder's Design mode showed last.
function storedDesign(): Record<string, string> {
  try {
    const saved = JSON.parse(localStorage.getItem('design') ?? '{}') as Record<string, string>
    // Only canvases count; anything else is looked up again.
    return Object.fromEntries(Object.entries(saved).filter(([, url]) => /^https?:\/\/[^/]+\/c\/[^/]+/.test(url)))
  } catch {
    return {}
  }
}

function storedModes(): Record<string, Mode> {
  try {
    return JSON.parse(localStorage.getItem('modes') ?? '{}')
  } catch {
    return {}
  }
}

/** `tree` showing `path`: its tab if open, else the preview tab replaced, else a new tab. */
function show(tree: TreeState, path: string, pin: boolean): TreeState {
  let { tabs, preview } = tree
  if (tabs.includes(path)) {
    if (pin && preview === path) preview = null
  } else if (preview && !pin) {
    tabs = tabs.map((tab) => (tab === preview ? path : tab))
    preview = path
  } else {
    const at = tree.file ? tabs.indexOf(tree.file) + 1 : tabs.length
    tabs = [...tabs.slice(0, at), path, ...tabs.slice(at)]
    if (!pin) preview = path
  }
  const recent = [path, ...tree.recent.filter((p) => p !== path)].slice(0, 20)
  return { ...tree, tabs, preview, file: path, recent }
}

/** `tree` without the tab of `path`; the tab beside it is shown if it was. */
function close(tree: TreeState, path: string): TreeState {
  const i = tree.tabs.indexOf(path)
  const tabs = tree.tabs.filter((tab) => tab !== path)
  const file = tree.file === path ? (tabs[i] ?? tabs[i - 1] ?? null) : tree.file
  return { ...tree, tabs, file, preview: tree.preview === path ? null : tree.preview }
}

export function App() {
  const [state, setState] = useState<State>({
    items: [],
    selected: null,
    recents: [],
    home: '',
    editors: [],
    editor: null,
    theme: null,
    codeFont: null,
    doop: null,
  })
  // ⌘P's palette is open.
  const [paletteOpen, setPaletteOpen] = useState(false)
  // Files are being dragged over the window.
  const [dropHover, setDropHover] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(storedSidebarOpen)
  const [sidebarWidth, setSidebarWidth] = useState(storedSidebarWidth)
  const [resizing, setResizing] = useState(false)
  // Markdown shows rendered or as its source.
  const [view, setView] = useState<View>('preview')
  // Each open folder keeps its own tree while another item is shown.
  const [trees, setTrees] = useState<Record<string, TreeState>>(storedTrees)
  // Each repo shows its files or its changes against HEAD.
  const [modes, setModes] = useState<Record<string, Mode>>(storedModes)
  const [diffStyle, setDiffStyle] = useState<DiffStyle>('split')
  // The changed file picked in the list, to scroll the diff to.
  const [diffTarget, setDiffTarget] = useState<{ path: string } | null>(null)
  // ⌘⇧F's search shows in the sidebar in place of the tree; the number brings the caret back.
  const [searching, setSearching] = useState(0)
  // A line picked in its results: the file opens with ⌘F's bar at that match.
  const [findAt, setFindAt] = useState<{ path: string; query: FindQuery; index: number } | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem('sidebarOpen', String(sidebarOpen))
      localStorage.setItem('sidebarWidth', String(sidebarWidth))
    } catch {}
  }, [sidebarOpen, sidebarWidth])

  useEffect(() => {
    try {
      const plain = Object.fromEntries(Object.entries(trees).map(([root, t]) => [root, { ...t, expanded: [...t.expanded] }]))
      localStorage.setItem('trees', JSON.stringify(plain))
      localStorage.setItem('modes', JSON.stringify(modes))
    } catch {}
  }, [trees, modes])

  // Dragging the sidebar's edge sets its width, as in Rex.
  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    const handle = event.currentTarget
    const startX = event.clientX
    const startWidth = sidebarWidth
    handle.setPointerCapture(event.pointerId)
    setResizing(true)
    const move = (e: PointerEvent) =>
      setSidebarWidth(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, startWidth + e.clientX - startX)))
    const end = () => {
      setResizing(false)
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', end)
      handle.removeEventListener('pointercancel', end)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', end)
    handle.addEventListener('pointercancel', end)
  }

  // ⌃⌘S and View › Hide Sidebar in the menu bar.
  useEffect(() => on('toggleSidebar', () => setSidebarOpen((open) => !open)), [])
  useEffect(() => on('dropHover', setDropHover), [])
  useEffect(() => on('quickOpen', () => setPaletteOpen(true)), [])
  useEffect(() => on('findInFolder', () => setSearching((n) => n + 1)), [])
  // Something inside an open folder was opened again: its folders open in the tree, and a file
  // opens in a tab.
  useEffect(
    () =>
      on('reveal', ({ root, path, folder }) => {
        setModes((all) => ({ ...all, [root]: 'files' }))
        setTrees((all) => {
          const tree = all[root] ?? emptyTree
          const expanded = new Set(tree.expanded)
          for (let i = path.lastIndexOf('/'); i > root.length; i = path.lastIndexOf('/', i - 1)) expanded.add(path.slice(0, i))
          if (folder) expanded.add(path)
          const next = { ...tree, expanded }
          return { ...all, [root]: folder ? next : show(next, path, false) }
        })
      }),
    [],
  )

  useEffect(() => {
    const show = (next: State) => {
      setState(next)
      applyTheme(next.theme)
    }
    const offState = on('state', show)
    const offWeb = on('openWeb', (url) => setWebQueue((queue) => [...queue, url]))
    const offTheme = on('theme', (theme) => {
      setState((s) => ({ ...s, theme }))
      applyTheme(theme)
    })
    call<State>('hello').then((first) => {
      show(first)
      if (first.openWeb?.length) setWebQueue(first.openWeb)
    })
    return () => {
      offWeb()
      offState()
      offTheme()
    }
  }, [])

  useEffect(() => {
    const root = document.documentElement.style
    if (state.codeFont) root.setProperty('--code-font', JSON.stringify(state.codeFont))
    else root.removeProperty('--code-font')
  }, [state.codeFont])

  const { items } = state

  const selected = items.find((item) => item.path === state.selected) ?? null
  const editor = state.editors.find((e) => e.id === state.editor) ?? null

  // An open file's folder takes its place, with the file open in its tree.
  const showFolder = (path: string) =>
    call<string | null>('showFolder', path).then((dir) => {
      if (dir) setTrees((all) => ({ ...all, [dir]: show(all[dir] ?? emptyTree, path, true) }))
    })

  // ⌘1–⌘9 go to the open items in order; ⌘⇧O shows the folder of an open file; ⌘← folds
  // every folder of the tree, unless the key is moving a caret in a text field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.metaKey || event.altKey || event.ctrlKey) return
      if (event.key === 'ArrowLeft' && !event.shiftKey) {
        const target = event.target as HTMLElement
        if (target.isContentEditable || target.closest('input, textarea')) return
        event.preventDefault()
        updateTree((t) => ({ ...t, expanded: new Set() }))
        return
      }
      if (event.shiftKey) {
        if (event.key.toLowerCase() !== 'o' || selected?.kind !== 'file') return
        event.preventDefault()
        showFolder(selected.path)
        return
      }
      const item = items[Number(event.key) - 1]
      if (!item) return
      event.preventDefault()
      call('select', item.path)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const root = selected?.kind === 'folder' ? selected.path : null
  const tree = root ? (trees[root] ?? emptyTree) : null
  const file = selected?.kind === 'file' ? selected.path : (tree?.file ?? null)
  const repo = root && selected?.branch ? root : null
  const changes = useChanges(repo)
  // The canvas the repo names in its AGENTS.md, read when the folder is shown.
  const [named, setNamed] = useState<Record<string, string | null>>({})
  useEffect(() => {
    if (!root || root in named) return
    repoCanvas(root).then((link) => setNamed((all) => ({ ...all, [root]: link })))
  }, [root, named])
  // Read again when the file is edited.
  useEffect(
    () =>
      on('fsChanged', ({ item, paths }) => {
        if (paths.some((p) => p === `${item}/AGENTS.md` || p === `${item}/CLAUDE.md`))
          setNamed((all) => Object.fromEntries(Object.entries(all).filter(([r]) => r !== item)))
      }),
    [],
  )
  // Changes need a repo, Design mode a Doop (Settings', or the one the repo names); the browser
  // only a folder.
  const doop = (root && named[root] && originOf(named[root]!)) || (state.doop ? toURL(state.doop) : null)
  const saved = root ? modes[root] : undefined
  const mode: Mode = saved === 'browser' || (saved === 'changes' && repo) || (saved === 'design' && doop) ? saved : 'files'
  const setMode = (next: Mode) => root && setModes((all) => ({ ...all, [root]: next }))
  // The browser: the folder's dev servers, and tabs of pages (its servers, or anything else).
  const ports = useBrowser(null, mode === 'browser', root).ports
  const tabs = useTabs(root, mode === 'browser', ports)
  const [addressFocus, setAddressFocus] = useState(0)
  // Design mode: the folder's Doop canvases, in a web view of its own beside the browser's.
  const designKey = root ? `design:${root}` : null
  const design = useBrowser(designKey, mode === 'design')
  const [designHome, setDesignHome] = useState(storedDesign)
  // The canvas shown is the folder's from now on.
  useEffect(() => {
    const url = design.state?.url
    if (!root || !url || !doop || !isCanvas(url, doop)) return
    setDesignHome((all) => {
      if (all[root] === url) return all
      const next = { ...all, [root]: url }
      try {
        localStorage.setItem('design', JSON.stringify(next))
      } catch {}
      return next
    })
  }, [root, doop, design.state?.url])
  // A folder with no canvas yet opens the one named like it, once its Doop page has loaded
  // (and again after signing in, when the page has moved on).
  const tried = useRef<Record<string, string>>({})
  useEffect(() => {
    const url = design.state?.url
    if (!root || !designKey || !doop || !url || design.state?.loading || designHome[root] || named[root]) return
    if (!url.startsWith(new URL(doop).origin) || isCanvas(url, doop) || tried.current[root] === url) return
    tried.current[root] = url
    openCanvasNamed(designKey, nameOf(root))
  }, [root, designKey, doop, design.state?.url, design.state?.loading, designHome, named])

  // Web addresses handed over (Rex's shortcut sends the pane's folder, then the address): Doop's
  // open in Design mode, others in the browser, both of the folder shown.
  const [webQueue, setWebQueue] = useState<string[]>([])
  useEffect(() => {
    if (!webQueue.length || !root) return
    for (const url of webQueue) {
      const isDoop = !!doop && url.startsWith(new URL(doop).origin)
      setMode(isDoop ? 'design' : 'browser')
      if (isDoop) call('browserGo', { key: `design:${root}`, action: 'load', url })
      else tabs.open(url)
    }
    setWebQueue([])
  }, [webQueue, root])
  useEffect(() => setDiffTarget(null), [repo])

  const updateTree = (change: (tree: TreeState) => TreeState) => {
    if (root) setTrees((all) => ({ ...all, [root]: change(all[root] ?? emptyTree) }))
  }

  const toggleFolder = (path: string) =>
    updateTree((t) => {
      const expanded = new Set(t.expanded)
      if (!expanded.delete(path)) expanded.add(path)
      return { ...t, expanded }
    })

  // A file inside the shown folder opens in its tree, with the folders above it opened;
  // anything else becomes an open item of its own.
  const openFile = (path: string) => {
    if (!root || !path.startsWith(root + '/')) return void call('openFile', path)
    updateTree((t) => {
      const expanded = new Set(t.expanded)
      for (let i = path.lastIndexOf('/'); i > root.length; i = path.lastIndexOf('/', i - 1)) {
        expanded.add(path.slice(0, i))
      }
      return show({ ...t, expanded }, path, false)
    })
  }

  // ⌘W closes the tab shown, and the window once no tab is left.
  const closeTab = useRef(() => {})
  closeTab.current = () => {
    if (mode === 'browser' && tabs.current) tabs.close(tabs.current.id)
    else if (tree?.file) updateTree((t) => close(t, t.file!))
    else call('closeWindow')
  }
  useEffect(() => on('closeTab', () => closeTab.current()), [])

  return (
    <div
      className={[styles.window, !sidebarOpen && styles.collapsed, resizing && styles.resizing].filter(Boolean).join(' ')}
    >
      <button
        className={styles.sidebarToggle}
        title={sidebarOpen ? 'Hide Sidebar (⌃⌘S)' : 'Show Sidebar (⌃⌘S)'}
        onClick={() => setSidebarOpen((open) => !open)}
      >
        <SFSymbol name="sidebar.left" size={18} />
      </button>
      <aside className={styles.sidebar} style={sidebarOpen ? { width: sidebarWidth } : undefined}>
        {sidebarOpen && (
          <div
            className={styles.resizer}
            data-no-drag
            title="Drag to resize; double-click for the default width"
            onPointerDown={startResize}
            onDoubleClick={() => setSidebarWidth(SIDEBAR_WIDTH)}
          />
        )}
        {/* The traffic lights sit at the left of this row. */}
        <div className={styles.titlebar} data-drag />
        <Sidebar
          items={items}
          selected={selected}
          home={state.home}
          tree={tree}
          panel={
            searching && root ? (
              <FolderSearch
                key={root}
                root={root}
                focus={searching}
                onOpen={(path, query, index) => {
                  setMode('files')
                  openFile(path)
                  setFindAt({ path, query, index })
                }}
                onClose={() => setSearching(0)}
              />
            ) : mode === 'changes' && changes ? (
              <ChangeList
                files={changes.files}
                top={changes.top}
                selected={diffTarget?.path ?? null}
                onSelect={(path) => setDiffTarget({ path })}
              />
            ) : null
          }
          onToggle={toggleFolder}
          // A file picked in the tree is shown, whichever mode the card was in.
          onOpen={(path) => {
            setMode('files')
            updateTree((t) => show(t, path, false))
          }}
          onPin={(path) => {
            setMode('files')
            updateTree((t) => show(t, path, true))
          }}
          onShowFolder={showFolder}
        />
      </aside>

      <main className={dropHover ? `${styles.card} ${styles.dropHover}` : styles.card}>
        <header className={styles.cardHeader} data-drag>
          {mode === 'browser' ? (
            <BrowserTabs
              tabs={tabs.tabs}
              current={tabs.current?.id ?? null}
              titleOf={(tab) => {
                const s = tabs.stateOf(tab.id)
                const url = s?.url ?? tab.url
                return s?.title || (url ? url.replace(/^https?:\/\//, '') : 'New Tab')
              }}
              onSelect={tabs.select}
              onClose={tabs.close}
              onAdd={() => {
                tabs.add()
                setAddressFocus((n) => n + 1)
              }}
            />
          ) : mode === 'design' ? (
            <BrowserBar state={design.state} ports={[]} go={design.go} />
          ) : mode === 'changes' ? (
            <span className={styles.title}>
              {changes ? `${changes.files.length} ${changes.files.length === 1 ? 'change' : 'changes'}` : ''}
              {changes && (
                <Stat
                  added={changes.files.reduce((n, f) => n + f.added, 0)}
                  removed={changes.files.reduce((n, f) => n + f.removed, 0)}
                />
              )}
            </span>
          ) : tree && tree.tabs.length > 0 ? (
            <Tabs
              tabs={tree.tabs}
              active={tree.file}
              preview={tree.preview}
              onSelect={(path) => updateTree((t) => ({ ...t, file: path }))}
              onPin={(path) => updateTree((t) => show(t, path, true))}
              onClose={(path) => updateTree((t) => close(t, path))}
            />
          ) : selected?.kind === 'file' ? (
            <Tabs tabs={[selected.path]} active={selected.path} preview={null} onSelect={() => {}} onPin={() => {}} />
          ) : (
            <span className={styles.title}>{selected ? nameOf(selected.path) : ''}</span>
          )}
          <div className={styles.actions}>
            {mode === 'files' && file && isRendered(file) && (
              <div className={styles.segmented}>
                <button className={view === 'preview' ? styles.on : undefined} title="Preview" onClick={() => setView('preview')}>
                  <EyeIcon />
                </button>
                <button className={view === 'source' ? styles.on : undefined} title="Source" onClick={() => setView('source')}>
                  <CodeIcon />
                </button>
              </div>
            )}
            {mode === 'changes' && (
              <div className={styles.segmented}>
                <button className={diffStyle === 'split' ? styles.on : undefined} title="Side by Side" onClick={() => setDiffStyle('split')}>
                  <SplitIcon />
                </button>
                <button className={diffStyle === 'unified' ? styles.on : undefined} title="Inline" onClick={() => setDiffStyle('unified')}>
                  <UnifiedIcon />
                </button>
              </div>
            )}
            {root && (
              <>
                {mode !== 'browser' && mode !== 'design' && <span className={styles.separator} />}
                <div className={styles.segmented}>
                  <button className={mode === 'files' ? styles.on : undefined} title="Files" onClick={() => setMode('files')}>
                    <FileIcon />
                  </button>
                  {repo && (
                    <button className={mode === 'changes' ? styles.on : undefined} title="Changes" onClick={() => setMode('changes')}>
                      <BranchIcon />
                      {!!changes?.files.length && <b className={styles.badge}>{changes.files.length}</b>}
                    </button>
                  )}
                  <button className={mode === 'browser' ? styles.on : undefined} title="Browser" onClick={() => setMode('browser')}>
                    <GlobeIcon />
                  </button>
                  {doop && (
                    <button className={mode === 'design' ? styles.on : undefined} title="Design" onClick={() => setMode('design')}>
                      <DesignIcon />
                    </button>
                  )}
                </div>
              </>
            )}
            {editor && (file || root) && mode !== 'browser' && mode !== 'design' && (
              <div className={styles.segmented}>
                <button title={`Open in ${editor.name}`} onClick={() => call('openInEditor', file ?? root)}>
                  <img className={styles.appIcon} src={`trike://appicon${editor.path}`} alt="" />
                </button>
                <button title="Reveal in Finder" onClick={() => call('revealInFinder', file ?? root)}>
                  <img className={styles.appIcon} src="trike://appicon/System/Library/CoreServices/Finder.app" alt="" />
                </button>
              </div>
            )}
            {(mode === 'browser' || mode === 'design') && (
              <div className={styles.segmented}>
                <button
                  title="Open in Default Browser"
                  disabled={!(mode === 'design' ? design : tabs).state?.url}
                  onClick={() => {
                    const url = (mode === 'design' ? design : tabs).state?.url
                    if (url) call('openURL', url)
                  }}
                >
                  <ExternalIcon />
                </button>
              </div>
            )}
          </div>
        </header>
        {mode === 'browser' && root ? (
          <>
            <div className={browserStyles.row}>
              <BrowserBar state={tabs.state} ports={ports ?? []} go={tabs.go} onPort={tabs.open} focus={addressFocus} />
            </div>
            {tabs.current && tabs.currentKey ? (
              <BrowserPage
                key={tabs.currentKey}
                viewKey={tabs.currentKey}
                home={tabs.current.url}
                state={tabs.state}
                go={tabs.go}
                covered={paletteOpen}
                empty="Type an address or search above, or pick a dev server."
              />
            ) : (
              <p className={styles.empty}>
                {ports?.length ? 'Pick a dev server above, or open a tab.' : 'No dev server is running in this folder. Open a tab to browse.'}
              </p>
            )}
          </>
        ) : mode === 'design' && root && designKey && doop && root in named ? (
          <BrowserPage
            key={designKey}
            viewKey={designKey}
            home={named[root] ?? designHome[root] ?? doop}
            state={design.state}
            go={design.go}
            covered={paletteOpen}
          />
        ) : mode === 'changes' ? (
          changes &&
          (changes.files.length ? (
            <Suspense>
              <DiffView
                changes={changes}
                diffStyle={diffStyle}
                light={state.theme?.appearance === 'light'}
                target={diffTarget}
              />
            </Suspense>
          ) : (
            <p className={styles.empty}>No changes against HEAD.</p>
          ))
        ) : file ? (
          <FilePane
            key={file}
            path={file}
            root={root}
            view={view}
            covered={paletteOpen}
            findAt={findAt?.path === file ? findAt : null}
            onOpenFile={openFile}
          />
        ) : selected ? (
          <p className={styles.empty}>Pick a file in the sidebar.</p>
        ) : (
          <Empty recents={state.recents} home={state.home} />
        )}
        {paletteOpen && root && tree && (
          <QuickOpen
            root={root}
            recent={tree.recent}
            onOpen={(path) => {
              setPaletteOpen(false)
              setMode('files')
              openFile(path)
            }}
            onClose={() => setPaletteOpen(false)}
          />
        )}
      </main>
    </div>
  )
}

type Mode = 'files' | 'changes' | 'browser' | 'design'

// The diff renderer is large; it loads the first time a repo's changes are shown.
const DiffView = lazy(() => import('./changes/DiffView').then((m) => ({ default: m.DiffView })))

