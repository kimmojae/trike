import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { call, on, type Item, type State } from './bridge'
import { FilePane, isMarkdown, isRendered, type View } from './FilePane'
import { nameOf, Sidebar, tilde, type TreeState } from './sidebar/Sidebar'
import { SpaceMenu } from './sidebar/SpaceMenu'
import { close, emptyTree, expandTo, moved, removed, savedTrees, show, toggle } from './sidebar/treeState'
import { useSidebar } from './sidebar/useSidebar'
import { Tabs } from './Tabs'
import { SFSymbol } from './SFSymbol'
import {
  BookOpen as ReadIcon,
  ChevronDown,
  Code as CodeIcon,
  Columns2 as SplitIcon,
  ExternalLink as ExternalIcon,
  Eye as EyeIcon,
  Files as FilesIcon,
  GitBranch as BranchIcon,
  Globe as GlobeIcon,
  Palette as DesignIcon,
  PencilLine as EditIcon,
  Rows2 as UnifiedIcon,
} from 'lucide-react'
import { QuickOpen } from './QuickOpen'
import { ChangesEmpty, Empty, FolderEmpty } from './Empty'
import { ChangeList, Stat } from './changes/ChangeList'
import type { DiffStyle } from './changes/DiffView'
import { useChanges } from './changes/useChanges'
import { BrowserBar, BrowserPage, BrowserTabs, DevServers } from './browser/Browser'
import { useTabs } from './browser/useTabs'
import browserStyles from './browser/Browser.module.css'
import { useBrowser } from './browser/useBrowser'
import { useDesign } from './browser/useDesign'
import { DoopOff } from './browser/DoopOff'
import { FolderSearch } from './search/FolderSearch'
import type { FindQuery } from './find/FindBar'
import { dropFolderAt } from './dropTarget'
import { useShortcuts } from './useShortcuts'
import { FocusControls } from './FocusControls'
import { OpenRecent } from './OpenRecent'
import { Tooltips } from './Tooltips'
import { useStored } from './useStored'
import { applyTheme } from './theme'
import styles from './App.module.css'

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
    doopBox: false,
    wrap: false,
    spaces: [],
    defaultSpace: { name: 'Default', icon: 'trike' },
  })
  // ⌘P's palette is open, or ⇧⌘P's, which starts on the menu's commands.
  const [palette, setPalette] = useState<'files' | 'commands' | 'recent' | null>(null)
  const paletteOpen = palette !== null
  // Files are being dragged over the window.
  const [dropHover, setDropHover] = useState(false)
  const sidebar = useSidebar()
  // Focus mode (⇧⌘↩): the card alone, full screen, for reading a file or presenting it.
  const [focus, setFocus] = useState(false)
  // Whether focus mode put the window in full screen, so leaving it takes the window back.
  const focusFullScreen = useRef(false)
  // Focus mode can put a Markdown file's contents away, for a page with nothing beside it.
  const [focusContents, setFocusContents] = useState(true)
  // Markdown shows rendered or as its source.
  const [view, setView] = useState<View>('preview')
  // Each open folder keeps its own tree (its tabs, open folders, the file shown) and mode while
  // another item is shown, and on to the next launch, as the open items do in the shell.
  const [trees, setTrees] = useStored<Record<string, TreeState>>('trees', {}, savedTrees)
  const [modes, setModes] = useStored<Record<string, Mode>>('modes', {})
  const [diffStyle, setDiffStyle] = useState<DiffStyle>('split')
  // The changed file picked in the list, to scroll the diff to.
  const [diffTarget, setDiffTarget] = useState<{ path: string } | null>(null)
  // ⌘⇧F's search shows in the sidebar in place of the tree; the number brings the caret back.
  const [searching, setSearching] = useState(0)
  // A line picked in its results: the file opens with ⌘F's bar at that match.
  const [findAt, setFindAt] = useState<{ path: string; query: FindQuery; index: number } | null>(null)

  // Files from another app: over the tree they go in its folder (Tree), elsewhere they open as
  // items, the card showing it will take them.
  useEffect(() => on('dropOver', (p) => setDropHover(!!p && !dropFolderAt(p.x, p.y))), [])
  useEffect(() => on('dropFiles', ({ paths, x, y }) => !dropFolderAt(x, y) && call('openPaths', paths)), [])
  useEffect(() => on('quickOpen', () => setPalette('files')), [])
  useEffect(() => on('commandPalette', () => setPalette('commands')), [])
  useEffect(() => on('openRecent', () => setPalette('recent')), [])
  useEffect(() => on('toggleView', () => toggleView.current()), [])
  useEffect(() => on('focus', () => setFocus((f) => !f)), [])
  useEffect(() => on('findInFolder', () => setSearching((n) => n + 1)), [])
  // Something inside an open folder was opened again: its folders open in the tree, and a file
  // opens in a tab.
  useEffect(
    () =>
      on('reveal', ({ root, path, folder }) => {
        setModes((all) => ({ ...all, [root]: 'files' }))
        setTrees((all) => {
          const tree = expandTo(all[root] ?? emptyTree, root, path)
          return { ...all, [root]: folder ? { ...tree, expanded: new Set(tree.expanded).add(path) } : show(tree, path, false) }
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
    const zoom = (z: number) => document.documentElement.style.setProperty('--zoom', String(z))
    const offZoom = on('zoom', zoom)
    const fullScreen = (on_: boolean) => document.documentElement.toggleAttribute('data-full-screen', on_)
    const offFullScreen = on('fullScreen', fullScreen)
    call<State>('hello').then((first) => {
      show(first)
      if (first.zoom) zoom(first.zoom)
      fullScreen(!!first.fullScreen)
      if (first.openWeb?.length) setWebQueue(first.openWeb)
    })
    return () => {
      offZoom()
      offFullScreen()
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
  // Spaces, as Arc's: Default, then those set in Settings, each holding the open items inside
  // its folder (the deepest that has one); the sidebar shows one at a time. The items in no
  // space's folder are Default's, or the first space's once Default is removed.
  const spaces: { name: string; folder: string | null; icon: string }[] = [
    ...(state.defaultSpace ? [{ ...state.defaultSpace, folder: null }] : []),
    ...state.spaces,
  ]
  const spaceOf = (path: string) => {
    let best = 0
    let depth = -1
    spaces.forEach((s, i) => {
      if (s.folder && (path === s.folder || path.startsWith(s.folder + '/')) && s.folder.length > depth) {
        best = i
        depth = s.folder.length
      }
    })
    return best
  }
  const [spaceName, setSpaceName] = useStored('space', '')
  const space = Math.max(0, spaces.findIndex((s) => s.name === spaceName))
  const shownItems = spaces.length > 1 ? items.filter((item) => spaceOf(item.path) === space) : items
  // The item each space showed last, to go back to.
  const last = useRef<Record<string, string>>({})
  if (selected) last.current[spaces[spaceOf(selected.path)].name] = selected.path
  // An item of another space picked (Rex's ⇧⌘E, ⌘O, or going to a space): that space, so it
  // shows. Before the frame is drawn, so the sidebar never shows one space with another's tree.
  useLayoutEffect(() => {
    if (state.selected) setSpaceName(spaces[spaceOf(state.selected)].name)
  }, [state.selected, state.spaces])
  const goToSpace = (index: number) => {
    const next = spaces[index]
    if (!next || index === space) return
    // The item it showed last, or its first, so the card shows one of them; the space changes
    // once that's picked, both at once. One with no items changes now.
    const pick = items.find((item) => item.path === last.current[next.name]) ?? items.find((item) => spaceOf(item.path) === index)
    if (pick) call('select', pick.path)
    else setSpaceName(next.name)
  }
  // A two-finger swipe across the sidebar drags the spaces as Arc's: the one shown follows the
  // fingers with the next beside it, and once they lift it goes on to that one if dragged
  // far enough, else springs back. Only a clearly sideways swipe starts it, so scrolling the
  // tree doesn't.
  const track = useRef<HTMLDivElement>(null)
  const [peek, setPeek] = useState<number | null>(null)
  const [spaceMenu, setSpaceMenu] = useState<DOMRect | null>(null)
  const swipe = useRef({ dx: 0, on: false, busy: false, touching: false })
  const settled = useRef(false)
  const move = (x: number, ms = 0) => {
    const el = track.current
    if (!el) return
    el.style.transition = ms ? `transform ${ms}ms ease-out` : 'none'
    el.style.transform = x ? `translateX(${x}px)` : ''
  }
  // Slides to space `index` beside the one shown (put there first), then shows it.
  const slideTo = (index: number) => {
    const el = track.current
    if (!el || !spaces[index] || index === space) return
    swipe.current.busy = true
    setPeek(index)
    requestAnimationFrame(() => {
      move(index > space ? -el.offsetWidth : el.offsetWidth, 220)
      window.setTimeout(() => {
        settled.current = true
        goToSpace(index)
      }, 220)
    })
  }
  const onSwipe = (event: React.WheelEvent) => {
    const el = track.current
    const s = swipe.current
    // Only while the fingers are on the trackpad, not the coasting after they lift.
    if (!el || spaces.length < 2 || s.busy || !s.touching) return
    if (!s.on && Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 2) return
    s.on = true
    const width = el.offsetWidth
    s.dx = Math.max(-width, Math.min(width, s.dx + event.deltaX))
    const next = space + Math.sign(s.dx)
    const there = next !== space && !!spaces[next]
    setPeek(there ? next : null)
    // Past the first or last space it gives only a little, as an edge does.
    move(-(there ? s.dx : s.dx * 0.25))
  }
  // The fingers lifted: on to the space beside if dragged past a third of the way, else back.
  const onLift = () => {
    const el = track.current
    const s = swipe.current
    s.touching = false
    if (!el || !s.on) return
    const dx = s.dx
    Object.assign(s, { on: false, dx: 0 })
    const next = space + Math.sign(dx)
    if (spaces[next] && Math.abs(dx) > el.offsetWidth / 3) return slideTo(next)
    move(0, 200)
    window.setTimeout(() => setPeek(null), 200)
  }
  const onLiftRef = useRef(onLift)
  onLiftRef.current = onLift
  useEffect(
    () =>
      on('swipe', (phase) => {
        if (phase === 'began') swipe.current.touching = true
        else onLiftRef.current()
      }),
    [],
  )
  // ⌃1–9 (View › Spaces) go to the spaces in order, as Aside's, at once: a key wants no slide.
  const goToSpaceRef = useRef(goToSpace)
  goToSpaceRef.current = goToSpace
  useEffect(() => on('goToSpace', (index) => goToSpaceRef.current(index)), [])
  // The space slid to now shows where the track was: put the track back without a jump.
  useLayoutEffect(() => {
    if (!settled.current) return
    settled.current = false
    move(0)
    setPeek(null)
    swipe.current.busy = false
  }, [space])
  const editor = state.editors.find((e) => e.id === state.editor) ?? null
  const root = selected?.kind === 'folder' ? selected.path : null
  const tree = root ? (trees[root] ?? emptyTree) : null
  const file = selected?.kind === 'file' ? selected.path : (tree?.file ?? null)
  const repo = root && selected?.branch ? root : null
  const changes = useChanges(repo)
  const github = useGitHub(repo)
  const saved = root ? modes[root] : undefined
  const design = useDesign(root, saved === 'design', state.doop)
  // Changes need a repo, Design mode a Doop; the browser only a folder.
  const mode: Mode = saved === 'browser' || (saved === 'changes' && repo) || (saved === 'design' && design.doop) ? saved : 'files'
  const setMode = (next: Mode) => root && setModes((all) => ({ ...all, [root]: next }))
  // The browser: the folder's dev servers, and tabs of pages (its servers, or anything else).
  const ports = useBrowser(null, mode === 'browser', root).ports
  const tabs = useTabs(root, mode === 'browser', ports)
  const [addressFocus, setAddressFocus] = useState(0)

  // Web addresses handed over (Rex's shortcut sends the pane's folder, then the address): Doop's
  // open in Design mode, others in the browser, both of the folder shown.
  const [webQueue, setWebQueue] = useState<string[]>([])
  useEffect(() => {
    if (!webQueue.length || !root) return
    for (const url of webQueue) {
      const isDoop = !!design.doop && url.startsWith(new URL(design.doop).origin)
      setMode(isDoop ? 'design' : 'browser')
      if (isDoop) call('browserGo', { key: design.key, action: 'load', url })
      else tabs.open(url)
    }
    setWebQueue([])
  }, [webQueue, root])
  useEffect(() => setDiffTarget(null), [repo])

  const updateTree = (change: (tree: TreeState) => TreeState) => {
    if (root) setTrees((all) => ({ ...all, [root]: change(all[root] ?? emptyTree) }))
  }

  const collapseTree = () => updateTree((t) => ({ ...t, expanded: new Set() }))
  useShortcuts(shownItems, collapseTree)

  // Follow the file shown, as herdr's explorer did: each time it changes (a tab picked, ⌘P), the
  // folders above it open, and the tree scrolls it into view (Tree).
  const shownFile = tree?.file ?? null
  useEffect(() => {
    if (!root || !shownFile?.startsWith(root + '/')) return
    updateTree((t) => {
      const next = expandTo(t, root, shownFile)
      return next.expanded.size === t.expanded.size ? t : next
    })
  }, [root, shownFile])

  // A file inside the shown folder opens in its tree, with the folders above it opened;
  // anything else becomes an open item of its own.
  const openFile = (path: string) => {
    if (!root || !path.startsWith(root + '/')) return void call('openFile', path)
    updateTree((t) => show(expandTo(t, root, path), path, false))
  }

  // Word wrap (⌥Z) is read by the code view's styles.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-wrap', state.wrap)
  }, [state.wrap])

  const wasFocus = useRef(false)
  useEffect(() => {
    document.documentElement.toggleAttribute('data-focus', focus)
    document.documentElement.toggleAttribute('data-no-contents', focus && !focusContents)
    if (focus === wasFocus.current) return
    wasFocus.current = focus
    if (focus) {
      // Light or dark and zoom changed in focus mode go back as it ends.
      call('focus', true)
      call<boolean>('setFullScreen', true).then((changed) => (focusFullScreen.current = !!changed))
    } else {
      call('focus', false)
      if (focusFullScreen.current) {
        focusFullScreen.current = false
        call('setFullScreen', false)
      }
    }
  }, [focus, focusContents])
  // Esc leaves it, unless it's for a field or the editor; so does leaving full screen.
  useEffect(() => {
    if (!focus) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.key !== 'Escape' || target.isContentEditable || target.closest('input, textarea')) return
      setFocus(false)
    }
    const offFullScreen = on('fullScreen', (full) => {
      if (!full) {
        focusFullScreen.current = false
        setFocus(false)
      }
    })
    window.addEventListener('keydown', onKey)
    return () => {
      offFullScreen()
      window.removeEventListener('keydown', onKey)
    }
  }, [focus])

  // ⌘E switches the file shown between read and edit (rendered and source for HTML and SVG).
  const toggleView = useRef(() => {})
  toggleView.current = () => {
    if (mode !== 'files' || !file || !isRendered(file)) return
    setView((v) => (v === 'preview' ? (isMarkdown(file) ? 'split' : 'source') : 'preview'))
  }

  // ⌘W closes the tab shown: a folder's file or browser tab, or a file open on its own. A folder
  // itself is closed from the sidebar, so ⌘W never closes it, and the window closes only once
  // nothing is open.
  const closeTab = useRef(() => {})
  closeTab.current = () => {
    if (mode === 'browser' && tabs.current) tabs.close(tabs.current.id)
    else if (tree?.file) updateTree((t) => close(t, t.file!))
    else if (selected?.kind === 'file') call('closeItem', selected.path)
    else if (!selected) call('closeWindow')
  }
  useEffect(() => on('closeTab', () => closeTab.current()), [])

  return (
    <div
      className={[styles.window, !sidebar.open && styles.collapsed, sidebar.resizing && styles.resizing].filter(Boolean).join(' ')}
    >
      <button
        className={styles.sidebarToggle}
        title={sidebar.open ? 'Hide Sidebar (⌃⌘S)' : 'Show Sidebar (⌃⌘S)'}
        onClick={sidebar.toggle}
      >
        <SFSymbol name="sidebar.left" size={20} />
      </button>
      <aside className={styles.sidebar} style={sidebar.open ? { width: sidebar.width } : undefined} onWheel={onSwipe}>
        {sidebar.open && (
          <div
            className={styles.resizer}
            data-no-drag
            title="Drag to resize; double-click for the default width"
            onPointerDown={sidebar.startResize}
            onDoubleClick={sidebar.resetWidth}
          />
        )}
        {/* The traffic lights sit at the left of this row; ⇧⌘P's palette and ⌘O at its right, as
            Rex has its buttons. */}
        <div className={styles.titlebar} data-drag>
          <button className={styles.titleButton} title="Commands (⇧⌘P)" onClick={() => setPalette('commands')}>
            <SFSymbol name="command" size={15} />
          </button>
          <button className={styles.titleButton} title="Open… (⌘O)" onClick={() => call('openPanel')}>
            <SFSymbol name="plus" size={15} />
          </button>
        </div>
        <div ref={track} className={styles.spaceTrack}>
        {/* The space beside, while a swipe or a dot brings it in. */}
        {/* Keyed by space, so the one slid in stays as it is, its tree read, once it shows. */}
        {peek !== null && peek !== space && (
          <div key={peek} className={styles.space} data-peek={peek > space ? 'next' : 'previous'}>
            {peekSidebar({
              items: items.filter((item) => spaceOf(item.path) === peek),
              allItems: items,
              last: last.current[spaces[peek].name] ?? null,
              home: state.home,
              trees,
            })}
          </div>
        )}
        <div key={space} className={styles.space}>
        <Sidebar
          items={shownItems}
          allItems={items}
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
          onToggle={(path) => updateTree((t) => toggle(t, path))}
          onCollapse={collapseTree}
          // A file picked in the tree is shown, whichever mode the card was in.
          onOpen={(path) => {
            setMode('files')
            updateTree((t) => show(t, path, false))
          }}
          onPin={(path) => {
            setMode('files')
            updateTree((t) => show(t, path, true))
          }}
          // A file made in the tree opens in a tab of its own, a Markdown one ready to write in.
          onCreated={(path, directory) => {
            if (directory) return
            setMode('files')
            updateTree((t) => show(t, path, true))
            if (isMarkdown(path)) setView('split')
          }}
          onMoved={(from, to) => updateTree((t) => moved(t, from, to))}
          onRemoved={(path) => updateTree((t) => removed(t, path))}
        />
        </div>
        </div>
        {/* The spaces at the sidebar's foot, as Arc's: the one shown's symbol with its menu at the
            left, a dot for each in the middle. */}
        {sidebar.open && spaces.length > 1 && (
          <div className={styles.spaces}>
            <button
              className={styles.spaceIcon}
              title={spaces[space].name}
              onClick={(event) => setSpaceMenu(event.currentTarget.getBoundingClientRect())}
            >
              <SFSymbol name={spaces[space].icon} size={16} />
              <ChevronDown size={12} />
            </button>
            <div className={styles.dots}>
              {spaces.map((s, i) => (
                <button
                  key={s.name}
                  className={i === space ? styles.on : undefined}
                  title={`${s.folder ? `${s.name}: ${tilde(s.folder, state.home)}` : s.name} (⌃${i + 1})`}
                  onClick={() => slideTo(i)}
                />
              ))}
            </div>
          </div>
        )}
        {spaceMenu && (
          <SpaceMenu spaces={spaces} current={space} anchor={spaceMenu} onPick={slideTo} onClose={() => setSpaceMenu(null)} />
        )}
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
              iconOf={(tab) => tabs.stateOf(tab.id)?.icon}
              onSelect={tabs.select}
              onClose={tabs.close}
              onAdd={() => {
                tabs.add()
                setAddressFocus((n) => n + 1)
              }}
            />
          ) : mode === 'design' ? (
            <BrowserBar state={design.state} go={design.go} />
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
            <Tabs
              tabs={[selected.path]}
              active={selected.path}
              preview={null}
              onSelect={() => {}}
              onPin={() => {}}
              onClose={() => call('closeItem', selected.path)}
            />
          ) : (
            <span className={styles.title}>{selected ? nameOf(selected.path) : ''}</span>
          )}
          <div className={styles.actions}>
            {mode === 'files' && file && isRendered(file) && (
              <div className={styles.segmented}>
                {/* Markdown is read or edited, with its page beside, as in Obsidian; HTML and SVG
                    show rendered or as their source. */}
                <button className={view === 'preview' ? styles.on : undefined} title={isMarkdown(file) ? 'Read (⌘E)' : 'Preview (⌘E)'} onClick={() => setView('preview')}>
                  {isMarkdown(file) ? <ReadIcon /> : <EyeIcon />}
                </button>
                {isMarkdown(file) ? (
                  <button className={view !== 'preview' ? styles.on : undefined} title="Edit (⌘E)" onClick={() => setView('split')}>
                    <EditIcon />
                  </button>
                ) : (
                  <button className={view === 'source' ? styles.on : undefined} title="Source (⌘E)" onClick={() => setView('source')}>
                    <CodeIcon />
                  </button>
                )}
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
                    <FilesIcon />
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
                  {design.doop && (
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
                {github && (
                  <button title="Open on GitHub" onClick={() => call('openURL', github)}>
                    <GitHubMark />
                  </button>
                )}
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
              <BrowserBar state={tabs.state} go={tabs.go} focus={addressFocus} />
            </div>
            {tabs.current && tabs.currentKey ? (
              <BrowserPage
                key={tabs.currentKey}
                viewKey={tabs.currentKey}
                home={tabs.current.url}
                state={tabs.state}
                go={tabs.go}
                covered={paletteOpen}
                blank={<DevServers ports={ports ?? []} onOpen={(url) => tabs.go('load', url)} />}
              />
            ) : (
              <DevServers ports={ports ?? []} onOpen={tabs.open} />
            )}
          </>
        ) : mode === 'design' && design.key && design.doop && design.ready ? (
          design.state?.error ? (
            <DoopOff doop={design.doop} doopBox={state.doopBox} retry={() => design.go('reload')} />
          ) : (
            <BrowserPage
              key={design.key}
              viewKey={design.key}
              home={design.home}
              state={design.state}
              go={design.go}
              covered={paletteOpen}
            />
          )
        ) : mode === 'changes' ? (
          changes &&
          (changes.files.length ? (
            <Suspense>
              <DiffView
                changes={changes}
                diffStyle={diffStyle}
                wrap={state.wrap}
                light={state.theme?.appearance === 'light'}
                target={diffTarget}
              />
            </Suspense>
          ) : (
            <ChangesEmpty branch={selected?.branch ?? null} />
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
          <FolderEmpty />
        ) : (
          <Empty recents={state.recents} home={state.home} />
        )}
        {focus && (
          <FocusControls
            light={state.theme?.appearance === 'light'}
            contents={mode === 'files' && file && isMarkdown(file) && view === 'preview' ? focusContents : null}
            onContents={() => setFocusContents((c) => !c)}
          />
        )}
        {palette === 'recent' && <OpenRecent recents={state.recents} home={state.home} onClose={() => setPalette(null)} />}
        {(palette === 'commands' || (palette === 'files' && tree)) && (
          <QuickOpen
            root={root}
            recent={tree?.recent ?? []}
            commands={palette === 'commands'}
            onOpen={(path) => {
              setPalette(null)
              setMode('files')
              openFile(path)
            }}
            onRun={(id) => {
              setPalette(null)
              call('runCommand', id)
            }}
            onClose={() => setPalette(null)}
          />
        )}
      </main>
      <Tooltips />
    </div>
  )
}

type Mode = 'files' | 'changes' | 'browser' | 'design'

// The diff renderer is large; it loads the first time a repo's changes are shown.
const DiffView = lazy(() => import('./changes/DiffView').then((m) => ({ default: m.DiffView })))


/** The repo's page on GitHub, its branch's once pushed: null outside a repo or without one. */
function useGitHub(repo: string | null) {
  const [page, setPage] = useState<string | null>(null)
  useEffect(() => {
    setPage(null)
    if (!repo) return
    let live = true
    call<string | null>('github', repo).then((url) => live && setPage(url))
    return () => {
      live = false
    }
  }, [repo])
  return page
}

/** GitHub's mark (Octicons' mark-github, MIT), in the header's colour; 12px, as its circle
    fills its box where Lucide's leave a margin. */
function GitHubMark() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden data-mark>
      <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
    </svg>
  )
}

/** Another space as it would show, while it slides in beside the one shown: its items, the one it
    showed last picked, and that folder's tree. Only to look at; nothing in it opens. A plain
    function, not a component, so it is the same Sidebar that shows once the space does. */
function peekSidebar({ items, allItems, last, home, trees }: {
  items: Item[]
  allItems: Item[]
  last: string | null
  home: string
  trees: Record<string, TreeState>
}) {
  const selected = items.find((item) => item.path === last) ?? items[0] ?? null
  const tree = selected?.kind === 'folder' ? (trees[selected.path] ?? emptyTree) : null
  const none = () => {}
  return (
    <Sidebar
      items={items}
      allItems={allItems}
      selected={selected}
      home={home}
      tree={tree}
      panel={null}
      onToggle={none}
      onCollapse={none}
      onOpen={none}
      onPin={none}
      onCreated={none}
      onMoved={none}
      onRemoved={none}
    />
  )
}
