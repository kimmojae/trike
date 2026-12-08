import { useEffect, useMemo, useRef } from 'react'
import { parsePatchFiles, registerCustomTheme, type CodeViewItem, type FileDiffMetadata } from '@pierre/diffs'
import { CodeView, type CodeViewHandle } from '@pierre/diffs/react'
import { call, type Changes, type FileContent } from '../bridge'
import { rexTheme } from '../code/rexTheme'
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
export function DiffView({ changes, diffStyle, light, target }: {
  changes: Changes
  diffStyle: DiffStyle
  /** The Rex theme is a light one. */
  light: boolean
  /** The file to scroll to; a new object scrolls again to the same file. */
  target: { path: string } | null
}) {
  const view = useRef<CodeViewHandle<undefined, undefined>>(null)
  const { top, patch } = changes

  const items = useMemo(
    (): CodeViewItem<undefined>[] =>
      parsePatchFiles(patch)
        .flatMap((p) => p.files)
        .map((fileDiff) => ({ id: `${top}/${fileDiff.name}`, type: 'diff', fileDiff })),
    [top, patch],
  )

  const options = useMemo(
    () => ({
      theme: 'rex-diff',
      themeType: light ? ('light' as const) : ('dark' as const),
      diffStyle,
      lineDiffType: 'word' as const,
      diffIndicators: 'classic' as const,
      hunkSeparators: 'line-info' as const,
      unsafeCSS: css,
      stickyHeaders: true,
      layout,
      overflow: 'scroll' as const,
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
    [top, diffStyle, light],
  )

  useEffect(() => {
    if (target) view.current?.scrollTo({ type: 'item', id: target.path, align: 'start' })
  }, [target])

  return <CodeView ref={view} className={styles.view} items={items} options={options} />
}
