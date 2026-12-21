import { lazy, Suspense } from 'react'
import type { Changes, DevPort, Item, State } from './bridge'
import { BrowserBar, BrowserPage, DevServers } from './browser/Browser'
import browserStyles from './browser/Browser.module.css'
import { DoopOff } from './browser/DoopOff'
import type { useDesign } from './browser/useDesign'
import type { useTabs } from './browser/useTabs'
import type { DiffStyle } from './changes/DiffView'
import { ChangesEmpty, Empty, FolderEmpty } from './Empty'
import { FilePane, type View } from './FilePane'
import type { FindQuery } from './find/FindBar'

/** What the card shows of a folder: its files, its changes, its browser, or its Doop canvas. */
export type Mode = 'files' | 'changes' | 'browser' | 'design'

// The diff renderer is large; it loads the first time a repo's changes are shown.
const DiffView = lazy(() => import('./changes/DiffView').then((m) => ({ default: m.DiffView })))

/** The card under its header: the browser or Design mode's page, the diff, the file shown, or
    what to open when there's none. */
export function CardBody({ mode, state, selected, root, file, view, findAt, covered, onOpenFile, tabs, ports, addressFocus, design, changes, diffStyle, diffTarget }: {
  mode: Mode
  state: State
  selected: Item | null
  root: string | null
  file: string | null
  view: View
  findAt: { path: string; query: FindQuery; index: number } | null
  /** Something lies over the card (a palette), so a native page steps aside. */
  covered: boolean
  onOpenFile: (path: string) => void
  tabs: ReturnType<typeof useTabs>
  ports: DevPort[] | null
  /** Changes when a new tab wants the caret in its address. */
  addressFocus: number
  design: ReturnType<typeof useDesign>
  changes: Changes | null
  diffStyle: DiffStyle
  diffTarget: { path: string } | null
}) {
  if (mode === 'browser' && root)
    return (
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
            covered={covered}
            blank={<DevServers ports={ports ?? []} onOpen={(url) => tabs.go('load', url)} />}
          />
        ) : (
          <DevServers ports={ports ?? []} onOpen={tabs.open} />
        )}
      </>
    )
  if (mode === 'design' && design.key && design.doop && design.ready)
    return design.state?.error ? (
      <DoopOff doop={design.doop} doopBox={state.doopBox} loading={design.state.loading} retry={() => design.go('reload')} />
    ) : (
      <BrowserPage key={design.key} viewKey={design.key} home={design.home} state={design.state} go={design.go} covered={covered} />
    )
  if (mode === 'changes')
    return (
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
    )
  if (file)
    return (
      <FilePane
        key={file}
        path={file}
        root={root}
        view={view}
        covered={covered}
        findAt={findAt?.path === file ? findAt : null}
        onOpenFile={onOpenFile}
      />
    )
  return selected ? <FolderEmpty /> : <Empty recents={state.recents} home={state.home} />
}
