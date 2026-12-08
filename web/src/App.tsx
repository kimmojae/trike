import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { call, on, type State } from './bridge'
import { FilePane, isMarkdown, type View } from './FilePane'
import { nameOf, Sidebar, type TreeState } from './sidebar/Sidebar'
import { Tabs } from './Tabs'
import { QuickOpen } from './QuickOpen'
import { Empty } from './Empty'
import { ChangeList, Stat } from './changes/ChangeList'
import type { DiffStyle } from './changes/DiffView'
import { useChanges } from './changes/useChanges'
import { BrowserBar, BrowserPage } from './browser/Browser'
import { useBrowser } from './browser/useBrowser'
import { applyTheme } from './theme'
import styles from './App.module.css'

function storedSidebarOpen() {
  try {
    return localStorage.getItem('sidebarOpen') !== 'false'
  } catch {
    return true
  }
}

const emptyTree: TreeState = { expanded: new Set(), tabs: [], preview: null, file: null, recent: [] }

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
    theme: null,
    codeFont: null,
  })
  // ⌘P's palette is open.
  const [paletteOpen, setPaletteOpen] = useState(false)
  // Files are being dragged over the window.
  const [dropHover, setDropHover] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(storedSidebarOpen)
  // Markdown shows rendered or as its source.
  const [view, setView] = useState<View>('preview')
  // Each open folder keeps its own tree while another item is shown.
  const [trees, setTrees] = useState<Record<string, TreeState>>({})
  // Each repo shows its files or its changes against HEAD.
  const [modes, setModes] = useState<Record<string, Mode>>({})
  const [diffStyle, setDiffStyle] = useState<DiffStyle>('split')
  // The changed file picked in the list, to scroll the diff to.
  const [diffTarget, setDiffTarget] = useState<{ path: string } | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem('sidebarOpen', String(sidebarOpen))
    } catch {}
  }, [sidebarOpen])

  // ⌃⌘S and View › Hide Sidebar in the menu bar.
  useEffect(() => on('toggleSidebar', () => setSidebarOpen((open) => !open)), [])
  useEffect(() => on('dropHover', setDropHover), [])
  useEffect(() => on('quickOpen', () => setPaletteOpen(true)), [])

  useEffect(() => {
    const show = (next: State) => {
      setState(next)
      applyTheme(next.theme)
    }
    const offState = on('state', show)
    const offTheme = on('theme', (theme) => {
      setState((s) => ({ ...s, theme }))
      applyTheme(theme)
    })
    call<State>('hello').then(show)
    return () => {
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

  // An open file's folder takes its place, with the file open in its tree.
  const showFolder = (path: string) =>
    call<string | null>('showFolder', path).then((dir) => {
      if (dir) setTrees((all) => ({ ...all, [dir]: show(all[dir] ?? emptyTree, path, true) }))
    })

  // ⌘1–⌘9 go to the open items in order; ⌘⇧O shows the folder of an open file.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.metaKey || event.altKey || event.ctrlKey) return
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
  // Changes need a repo; the browser only a folder.
  const saved = root ? modes[root] : undefined
  const mode: Mode = saved === 'browser' || (saved === 'changes' && repo) ? saved : 'files'
  const setMode = (next: Mode) => root && setModes((all) => ({ ...all, [root]: next }))
  const browser = useBrowser(root, mode === 'browser')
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
    if (tree?.file) updateTree((t) => close(t, t.file!))
    else call('closeWindow')
  }
  useEffect(() => on('closeTab', () => closeTab.current()), [])

  return (
    <div className={sidebarOpen ? styles.window : `${styles.window} ${styles.collapsed}`}>
      <button
        className={styles.sidebarToggle}
        title={sidebarOpen ? 'Hide Sidebar (⌃⌘S)' : 'Show Sidebar (⌃⌘S)'}
        onClick={() => setSidebarOpen((open) => !open)}
      >
        <SidebarIcon />
      </button>
      <aside className={styles.sidebar}>
        {/* The traffic lights sit at the left of this row. */}
        <div className={styles.titlebar} data-drag />
        <Sidebar
          items={items}
          selected={selected}
          home={state.home}
          tree={tree}
          changes={
            mode === 'changes' && changes ? (
              <ChangeList
                files={changes.files}
                top={changes.top}
                selected={diffTarget?.path ?? null}
                onSelect={(path) => setDiffTarget({ path })}
              />
            ) : null
          }
          onToggle={toggleFolder}
          onOpen={(path) => updateTree((t) => show(t, path, false))}
          onPin={(path) => updateTree((t) => show(t, path, true))}
          onShowFolder={showFolder}
        />
      </aside>

      <main className={dropHover ? `${styles.card} ${styles.dropHover}` : styles.card}>
        <header className={styles.cardHeader} data-drag>
          {mode === 'browser' ? (
            <BrowserBar state={browser.state} ports={browser.ports ?? []} go={browser.go} />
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
            {mode === 'files' && file && isMarkdown(file) && (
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
                {mode !== 'browser' && <span className={styles.separator} />}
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
                </div>
              </>
            )}
            {mode === 'browser' && (
              <div className={styles.segmented}>
                <button
                  title="Open in Default Browser"
                  disabled={!browser.state?.url}
                  onClick={() => browser.state?.url && call('openURL', browser.state.url)}
                >
                  <ExternalIcon />
                </button>
              </div>
            )}
          </div>
        </header>
        {mode === 'browser' && root ? (
          <BrowserPage
            key={root}
            root={root}
            state={browser.state}
            ports={browser.ports}
            go={browser.go}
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
          <FilePane key={file} path={file} root={root} view={view} onOpenFile={openFile} />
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

type Mode = 'files' | 'changes' | 'browser'

// The diff renderer is large; it loads the first time a repo's changes are shown.
const DiffView = lazy(() => import('./changes/DiffView').then((m) => ({ default: m.DiffView })))

function FileIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M4 1.5h5l3.5 3.5v9a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V2a.5.5 0 0 1 .5-.5z" />
      <path d="M9 1.5V5h3.5" />
    </svg>
  )
}

function BranchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <circle cx="4.5" cy="3.5" r="1.5" />
      <circle cx="4.5" cy="12.5" r="1.5" />
      <circle cx="11.5" cy="5.5" r="1.5" />
      <path d="M4.5 5v6M11.5 7c0 2.5-7 1.5-7 4" />
    </svg>
  )
}

function GlobeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <circle cx="8" cy="8" r="6" />
      <path d="M2 8h12M8 2c2 2 2 10 0 12M8 2c-2 2-2 10 0 12" />
    </svg>
  )
}

function ExternalIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <rect x="2" y="2" width="12" height="12" rx="3" />
      <path d="M6.5 9.5l4-4M7 5.5h3.5V9" />
    </svg>
  )
}

function SplitIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <rect x="2" y="2.5" width="12" height="11" rx="2" />
      <path d="M8 2.5v11" />
    </svg>
  )
}

function UnifiedIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <rect x="2" y="2.5" width="12" height="11" rx="2" />
      <path d="M2 8h12" />
    </svg>
  )
}

/** The sidebar.left symbol: a rounded window with its left column marked. */
function SidebarIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4">
      <rect x="2" y="3.5" width="14" height="11" rx="2.5" />
      <path d="M7 3.5v11" />
      <path d="M3.9 6.3h1.4M3.9 8.3h1.4M3.9 10.3h1.4" strokeLinecap="round" />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
    </svg>
  )
}

function CodeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" />
    </svg>
  )
}
