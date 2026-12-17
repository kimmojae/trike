import { useEffect, useState } from 'react'
import { call, useBridgeEvent } from './bridge'
import { isMarkdown, isRendered, type View } from './FilePane'
import { nameOf } from './paths'
import { Sidebar, type TreeState } from './sidebar/Sidebar'
import { peekSidebar, SpaceSwitcher, useSpaces, useSpaceSwipe } from './sidebar/spaces'
import { close, emptyTree, expandTo, moved, removed, savedTrees, show, toggle } from './sidebar/treeState'
import { useSidebar } from './sidebar/useSidebar'
import { Tabs } from './Tabs'
import { SFSymbol } from './SFSymbol'
import { QuickOpen } from './QuickOpen'
import { ChangeList, Stat } from './changes/ChangeList'
import type { DiffStyle } from './changes/DiffView'
import { useChangedCount, useChanges } from './changes/useChanges'
import { BrowserBar, BrowserTabs } from './browser/Browser'
import { useTabs } from './browser/useTabs'
import { useBrowser } from './browser/useBrowser'
import { useDesign } from './browser/useDesign'
import { FolderSearch } from './search/FolderSearch'
import type { FindQuery } from './find/FindBar'
import { dropFolderAt } from './dropTarget'
import { useShortcuts } from './useShortcuts'
import { FocusControls } from './FocusControls'
import { OpenRecent } from './OpenRecent'
import { Tooltips } from './Tooltips'
import { useStoredByFolder } from './useStored'
import { useShellState } from './useShellState'
import { useLastRegion, useTextZoom } from './useTextZoom'
import { useFocusMode } from './useFocusMode'
import { CardActions } from './CardActions'
import { CardBody, type Mode } from './CardBody'
import styles from './App.module.css'

export function App() {
  const { state, webQueue, setWebQueue } = useShellState()
  // ⌘P's palette is open, or ⇧⌘P's, which starts on the menu's commands.
  const [palette, setPalette] = useState<'files' | 'commands' | 'recent' | null>(null)
  const paletteOpen = palette !== null
  // Files are being dragged over the window.
  const [dropHover, setDropHover] = useState(false)
  const sidebar = useSidebar()
  const { focus, contents: focusContents, toggleContents: toggleFocusContents } = useFocusMode()
  // Markdown shows rendered or as its source.
  const [view, setView] = useState<View>('preview')
  // Each open folder keeps its own tree (its tabs, open folders, the file shown) and mode while
  // another item is shown, and on to the next launch, as the open items do in the shell.
  const [trees, setTrees] = useStoredByFolder<TreeState>('trees', savedTrees)
  const [modes, setModes] = useStoredByFolder<Mode>('modes')
  const [diffStyle, setDiffStyle] = useState<DiffStyle>('split')
  // The changed file picked in the list, to scroll the diff to.
  const [diffTarget, setDiffTarget] = useState<{ path: string } | null>(null)
  // ⇧⌘F's search shows in the sidebar in place of the tree; the number brings the caret back.
  const [searching, setSearching] = useState(0)
  // A line picked in its results: the file opens with ⌘F's bar at that match.
  const [findAt, setFindAt] = useState<{ path: string; query: FindQuery; index: number } | null>(null)

  // Files from another app: over the tree they go in its folder (Tree), elsewhere they open as
  // items, the card showing it will take them.
  useBridgeEvent('dropOver', (p) => setDropHover(!!p && !dropFolderAt(p.x, p.y)))
  useBridgeEvent('dropFiles', ({ paths, x, y }) => !dropFolderAt(x, y) && call('openPaths', paths))
  useBridgeEvent('quickOpen', () => setPalette('files'))
  useBridgeEvent('commandPalette', () => setPalette('commands'))
  useBridgeEvent('openRecent', () => setPalette('recent'))
  useBridgeEvent('findInFolder', () => setSearching((n) => n + 1))
  // Something inside an open folder was opened again: its folders open in the tree, and a file
  // opens in a tab.
  useBridgeEvent('reveal', ({ root, path, folder }) => {
    setModes((all) => ({ ...all, [root]: 'files' }))
    setTrees((all) => {
      const tree = expandTo(all[root] ?? emptyTree, root, path)
      return { ...all, [root]: folder ? { ...tree, expanded: new Set(tree.expanded).add(path) } : show(tree, path, false) }
    })
  })

  const { items } = state
  const selected = items.find((item) => item.path === state.selected) ?? null
  const { spaces, space, spaceOf, shownItems, last, goToSpace } = useSpaces(state, selected)
  const { track, peek, onSwipe, slideTo } = useSpaceSwipe(spaces, space, goToSpace)
  const editor = state.editors.find((e) => e.id === state.editor) ?? null
  const root = selected?.kind === 'folder' ? selected.path : null
  const tree = root ? (trees[root] ?? emptyTree) : null
  const file = selected?.kind === 'file' ? selected.path : (tree?.file ?? null)
  const repo = root && selected?.branch ? root : null
  const saved = root ? modes[root] : undefined
  const design = useDesign(root, saved === 'design', state.doop)
  // Changes need a repo, Design mode a Doop; the browser only a folder.
  const mode: Mode = saved === 'browser' || (saved === 'changes' && repo) || (saved === 'design' && design.doop) ? saved : 'files'
  const setMode = (next: Mode) => root && setModes((all) => ({ ...all, [root]: next }))
  // The whole diff is read only while it shows; the header's badge needs only the count.
  const changes = useChanges(mode === 'changes' ? repo : null)
  const regions = useLastRegion()
  useTextZoom(() => regions.region.current === 'card' && mode !== 'browser' && mode !== 'design')
  const changedCount = useChangedCount(repo)
  // The browser: the folder's dev servers, and tabs of pages (its servers, or anything else).
  const ports = useBrowser(null, mode === 'browser', root).ports
  const tabs = useTabs(root, mode === 'browser', ports)
  const [addressFocus, setAddressFocus] = useState(0)

  // Web addresses handed over (Rex's shortcut sends the pane's folder, then the address): Doop's
  // open in Design mode, others in the browser, both of the folder shown.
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

  // ⌘E switches the file shown between read and edit (rendered and source for HTML and SVG).
  useBridgeEvent('toggleView', () => {
    if (mode !== 'files' || !file || !isRendered(file)) return
    setView((v) => (v === 'preview' ? (isMarkdown(file) ? 'split' : 'source') : 'preview'))
  })

  // ⌘W closes the tab shown: a folder's file or browser tab, or a file open on its own. A folder
  // itself is closed from the sidebar, so ⌘W never closes it, and the window closes only once
  // nothing is open.
  useBridgeEvent('closeTab', () => {
    if (mode === 'browser' && tabs.current) tabs.close(tabs.current.id)
    else if (tree?.file) updateTree((t) => close(t, t.file!))
    else if (selected?.kind === 'file') call('closeItem', selected.path)
    else if (!selected) call('closeWindow')
  })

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
      <aside className={styles.sidebar} style={sidebar.open ? { width: sidebar.width } : undefined} onWheel={onSwipe} {...regions.sidebar}>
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
              last: last[spaces[peek].name] ?? null,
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
        <SpaceSwitcher shown={sidebar.open && spaces.length > 1} spaces={spaces} space={space} home={state.home} onPick={slideTo} />
      </aside>

      <main className={dropHover ? `${styles.card} ${styles.dropHover}` : styles.card} {...regions.card}>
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
          <CardActions
            mode={mode}
            onMode={setMode}
            root={root}
            repo={repo}
            file={file}
            view={view}
            onView={setView}
            diffStyle={diffStyle}
            onDiffStyle={setDiffStyle}
            changes={mode === 'changes' && changes ? changes.files.length : changedCount}
            doop={!!design.doop}
            editor={editor}
            url={(mode === 'design' ? design : tabs).state?.url ?? null}
          />
        </header>
        <CardBody
          mode={mode}
          state={state}
          selected={selected}
          root={root}
          file={file}
          view={view}
          findAt={findAt}
          covered={paletteOpen}
          onOpenFile={openFile}
          tabs={tabs}
          ports={ports}
          addressFocus={addressFocus}
          design={design}
          changes={changes}
          diffStyle={diffStyle}
          diffTarget={diffTarget}
        />
        {focus && (
          <FocusControls
            light={state.theme?.appearance === 'light'}
            contents={mode === 'files' && file && isMarkdown(file) && view === 'preview' ? focusContents : null}
            onContents={toggleFocusContents}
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
