import { useEffect, useMemo, useRef } from 'react'
import { parsePatchFiles, registerCustomTheme, type CodeViewItem, type FileDiffMetadata } from '@pierre/diffs'
import { CodeView, useSearchState, type CodeViewHandle, type SearchSession } from '@pierre/diffs/react'
import { call, on, type Changes, type FileContent } from '../bridge'
import { FindBar, initialQuery, rememberQuery } from '../find/FindBar'
import { rexTheme } from '../code/rexTheme'
import { isImage } from '../ImageView'
import { ImageChanges } from './ImageChanges'
import styles from './DiffView.module.css'

// Diffs are coloured with the same Shiki theme as the code view: Rex's terminal colours. Its
// background is the card's rather than none, so the sticky file headers hide what scrolls under.
registerCustomTheme('rex-diff', async () => ({
  ...rexTheme,
  name: 'rex-diff',
  colors: { ...rexTheme.colors, 'editor.background': 'rgb(var(--super-pane))' },
}))

export type DiffStyle = 'split' | 'unified'

// Inside the shadow root, the rows as the Doop design has them: a thin file header between
// borders, folded lines as a quiet strip, no hatching beside added or removed lines.
const css = `
[data-diffs-header=default] {
  min-height: 36px;
  border-block: 1px solid rgb(var(--super-border));
  font-size: 12px;
}
[data-separator=line-info], [data-separator=line-info-basic], [data-separator=metadata] {
  height: 28px;
}
[data-separator-wrapper], [data-separator-content] {
  border-radius: 0;
  font-size: 11px;
}
[data-content-buffer] {
  background-image: none;
  background-color: var(--empty-side);
}
`

// Files follow one another with nothing between them but their headers.
const layout = { paddingTop: 0, paddingBottom: 0, gap: 0 }

/** Every changed file of a repo, one after another, as on a GitHub pull request. */
export function DiffView({ changes, diffStyle, wrap, light, target }: {
  changes: Changes
  diffStyle: DiffStyle
  /** Long lines go on below (⌥Z). */
  wrap: boolean
  /** The Rex theme is a light one. */
  light: boolean
  /** The file to scroll to; a new object scrolls again to the same file. */
  target: { path: string } | null
}) {
  const view = useRef<CodeViewHandle<undefined, undefined>>(null)
  const { top, patch } = changes

  // Images have no lines to diff; they show above the diff, before and after.
  const images = useMemo(() => changes.files.filter((f) => isImage(f.path)), [changes])
  const stamp = useMemo(() => Date.now(), [changes])
  const items = useMemo(
    (): CodeViewItem<undefined>[] =>
      parsePatchFiles(patch)
        .flatMap((p) => p.files)
        .filter((fileDiff) => !isImage(fileDiff.name))
        .map((fileDiff) => ({ id: `${top}/${fileDiff.name}`, type: 'diff', fileDiff })),
    [top, patch],
  )
  const scroller = useRef<HTMLDivElement>(null)

  const options = useMemo(
    () => ({
      theme: 'rex-diff',
      themeType: light ? ('light' as const) : ('dark' as const),
      diffStyle,
      lineDiffType: 'word' as const,
      diffIndicators: 'classic' as const,
      hunkSeparators: 'line-info' as const,
      unsafeCSS: css,
      // ⌘F comes from the menu, as everywhere else in the app.
      searchOptions: { disableShortcuts: true },
      stickyHeaders: true,
      layout,
      overflow: wrap ? ('wrap' as const) : ('scroll' as const),
      // Showing more lines around a change needs both whole files.
      loadDiffFiles: async (fileDiff: FileDiffMetadata) => {
        const oldName = fileDiff.prevName ?? fileDiff.name
        const [old, now] = await Promise.all([
          call<string | null>('gitHeadContents', `${top}/${oldName}`),
          call<FileContent>('readFile', `${top}/${fileDiff.name}`),
        ])
        return {
          oldFile: { name: oldName, contents: old ?? '' },
          newFile: { name: fileDiff.name, contents: now.kind === 'text' ? now.text : '' },
        }
      },
    }),
    [top, diffStyle, wrap, light],
  )

  useEffect(() => {
    if (!target) return
    if (isImage(target.path)) {
      const el = scroller.current?.querySelector(`[data-image-change="${CSS.escape(target.path)}"]`)
      el?.scrollIntoView({ block: 'start' })
    } else view.current?.scrollTo({ type: 'item', id: target.path, align: 'start' })
  }, [target])

  // ⌘F searches every file's lines, the ones scrolled out of sight too.
  useEffect(
    () =>
      on('find', (action) => {
        const v = view.current
        if (!v) return
        if (action === 'open') {
          // An open bar keeps its query; a new one starts from the selection or the last query.
          v.openSearch({ mode: 'find', scope: 'all', query: v.isSearchOpen() ? undefined : initialQuery().text })
        } else if (v.isSearchOpen()) v.navigateSearch(action)
      }),
    [],
  )

  return (
    <CodeView
      ref={view}
      containerRef={scroller}
      className={styles.view}
      items={items}
      renderCodeViewHeader={() => images.length > 0 && <ImageChanges files={images} top={top} stamp={stamp} />}
      options={options}
      renderSearchPanel={(session, inputRef) => <DiffFind session={session} inputRef={inputRef} />}
    />
  )
}

/** The library's search, shown with the app's own find bar. */
function DiffFind({ session, inputRef }: { session: SearchSession; inputRef: (node: HTMLInputElement | null) => void }) {
  const state = useSearchState(session)
  const query = { text: state.text, caseSensitive: state.caseSensitive, wholeWord: state.wholeWord, regex: state.regex }
  return (
    <FindBar
      query={query}
      result={{ count: state.matchCount, current: state.currentMatchIndex, searching: state.searching }}
      onQuery={(patch) => {
        rememberQuery({ ...query, ...patch })
        session.setState(patch)
      }}
      onNavigate={(direction) => session.navigate(direction)}
      onClose={() => session.close()}
      inputRef={inputRef}
      panelRef={(element) => session.panelRef(element)}
    />
  )
}
