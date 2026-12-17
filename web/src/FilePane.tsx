import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { call, on, touches, type FileContent } from './bridge'
import { FindBar, type FindQuery, type FindResult } from './find/FindBar'
import { useDomFind } from './find/domFind'
import { useFind, useNativeFind } from './find/useFind'
import { CodeView } from './code/CodeView'
import { MarkdownView } from './markdown/MarkdownView'
import type { EditorControl } from './markdown/MarkdownEditor'
import { HtmlPreview } from './HtmlPreview'
import { ImageView, isImage } from './ImageView'
import { QuickLook, isQuickLook } from './QuickLook'
import { AudioView, isAudio } from './AudioView'
import { formatSize } from './files'
import { parentOf } from './paths'
import { dragPointer } from './dragPointer'
import { Notice } from './Notice'
import { useStored } from './useStored'
import { FileQuestion, FileText, FileX, Folder } from 'lucide-react'
import styles from './FilePane.module.css'

/** Rendered, or its source: a Markdown file's editable, with the rendered page beside it. */
export type View = 'preview' | 'split' | 'source'

export const isMarkdown = (path: string) => /\.(md|markdown|mdown|mkd)$/i.test(path)
const isHtml = (path: string) => /\.html?$/i.test(path)
const isSvg = (path: string) => /\.svg$/i.test(path)
/** Files shown rendered by default, with their source a click away. */
export const isRendered = (path: string) => isMarkdown(path) || isHtml(path) || isSvg(path)
/** Plain text worth changing a line of without the code editor: env files (.env, .env.local)
    and .txt. It shows editable at once, as editors show it: read, it would look the same. Code
    itself goes to the editor, which knows the language. */
export const isPlainText = (path: string) => /(^|\/)\.env(\.[^/]*)?$|\.txt$/i.test(path)


/** The card's body for one file: where it is, then its contents. */
export function FilePane({ path, root, view, covered, findAt, onOpenFile }: {
  path: string
  /** The open folder the file is in, if any: the crumbs start there. */
  root: string | null
  view: View
  /** Something lies over the card (⌘P), so a rendered HTML page steps aside. */
  covered: boolean
  /** Open ⌘F's bar at this match: a line picked in ⇧⌘F's results. */
  findAt: { query: FindQuery; index: number } | null
  onOpenFile: (path: string) => void
}) {
  const [content, setContent] = useState<FileContent | null>(null)
  const body = useRef<HTMLDivElement>(null)
  // Only Markdown has a side by side view; anything else shows rendered in it.
  const html = isHtml(path) && view !== 'source'
  // An SVG is an image too, its source a click away.
  const image = isImage(path) && (!isSvg(path) || view !== 'source')
  // Documents, and any other file that isn't text, go to Quick Look.
  const audio = isAudio(path)
  const quickLook = !image && !audio && (isQuickLook(path) || content?.kind === 'binary')

  // A Markdown file's source is editable, with the page beside it following the text as it's
  // typed (hidden when the card is too narrow for both); plain text is, alone.
  const editing = (isPlainText(path) || (isMarkdown(path) && view !== 'preview')) && content?.kind === 'text'
  const [draft, setDraft] = useState<string | null>(null)
  const draftTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const onDraft = (text: string) => {
    clearTimeout(draftTimer.current)
    draftTimer.current = setTimeout(() => setDraft(text), 150)
  }
  const editorControl = useRef<EditorControl | null>(null)
  const split = useSplit()

  // ⌘F finds in the text shown, asks the native web view of a rendered HTML file, or searches
  // the editor's text (which lays out only the lines in view, so the DOM can't be searched).
  let navigate = (_: 'next' | 'previous') => {}
  const find = useFind((direction) => navigate(direction), findAt)
  const inText = useDomFind(body, html || editing ? null : find.query)
  const inPage = useNativeFind(`file:${path}`, html ? find.query : null)
  const [editorResult, setEditorResult] = useState<FindResult>({ count: 0, current: undefined })
  const editorStep = useRef<((direction: 'next' | 'previous') => void) | null>(null)
  const inEditor = { result: editorResult, navigate: (d: 'next' | 'previous') => editorStep.current?.(d) }
  const finder = html ? inPage : editing ? inEditor : inText
  navigate = finder.navigate

  // Read again when the file changes on disk, as editors do.
  useEffect(() => {
    let current = true
    const read = () => call<FileContent>('readFile', path).then((c) => current && setContent(c))
    read()
    const off = on('fsChanged', (change) => touches(change, path) && read())
    return () => {
      current = false
      off()
    }
  }, [path])

  const inRoot = root !== null && path.startsWith(root + '/')
  const parts = (inRoot ? path.slice(root.length) : path).split('/').filter(Boolean)
  const crumbs = inRoot ? parts.slice(0, -1) : parts.slice(-4, -1)

  const findBar = find.query && (
    <FindBar
      query={find.query}
      result={finder.result}
      focus={find.focus}
      onQuery={find.update}
      onNavigate={finder.navigate}
      onClose={find.close}
      textOnly={html}
      inline={html}
    />
  )

  return (
    <>
      <div className={styles.crumbs}>
        <span className={styles.path} title={path}>
          {!inRoot && parts.length > 4 && <span>… ›</span>}
          {crumbs.map((part, i) => (
            <span key={i}>{part} ›</span>
          ))}
          <span className={styles.current}>{parts.at(-1)}</span>
        </span>
      </div>
      <div className={styles.stage}>
        {/* Over an HTML page's native view nothing can float, so its bar takes a layer of its
            own above the page, in the place and at the size the floating one has. */}
        {findBar}
        <div className={styles.body} ref={body}>
          {html ? (
            <HtmlPreview path={path} readAccess={root ?? parentOf(path)} covered={covered} />
          ) : image ? (
            <ImageView path={path} size={content?.size ?? null} />
          ) : audio ? (
            <AudioView path={path} size={content?.size ?? null} />
          ) : quickLook ? (
            <QuickLook path={path} covered={covered} />
          ) : editing && content.kind === 'text' && !isMarkdown(path) ? (
            <Suspense>
              <MarkdownEditor
                path={path}
                text={content.text}
                plain
                onSaved={(text) => setContent({ kind: 'text', size: new Blob([text]).size, text })}
                control={editorControl}
                find={find.query}
                onFindResult={setEditorResult}
                findStep={editorStep}
              />
            </Suspense>
          ) : editing && content.kind === 'text' ? (
            <Suspense>
              <div className={styles.split} ref={split.box} style={{ '--ratio': split.ratio } as CSSProperties}>
                <div className={styles.pane}>
                  <MarkdownEditor
                    path={path}
                    text={content.text}
                    onSaved={(text) => setContent({ kind: 'text', size: new Blob([text]).size, text })}
                    onChange={onDraft}
                    control={editorControl}
                    find={find.query}
                    onFindResult={setEditorResult}
                    findStep={editorStep}
                  />
                </div>
                <div
                  className={styles.divider}
                  title="Drag to resize; double-click for half and half"
                  onPointerDown={split.startResize}
                  onDoubleClick={split.reset}
                />
                <div className={styles.pane}>
                  <MarkdownView
                    path={path}
                    text={draft ?? content.text}
                    onOpenFile={onOpenFile}
                    toc={false}
                    onTask={(line, checked) => editorControl.current?.toggleTask(line, checked)}
                  />
                </div>
              </div>
            </Suspense>
          ) : (
            content && <Contents path={path} content={content} view={view} onOpenFile={onOpenFile} />
          )}
        </div>
      </div>
    </>
  )
}

const SPLIT_MIN = 0.2

/** How much of the card the editor takes beside its page: its divider dragged, as the sidebar's
    edge is; double-clicked, half and half. Carries over to the next launch. */
function useSplit() {
  const box = useRef<HTMLDivElement>(null)
  const [ratio, setRatio] = useStored('splitRatio', 0.5, {
    parse: (saved) => {
      const ratio = Number(saved)
      return ratio >= SPLIT_MIN && ratio <= 1 - SPLIT_MIN ? ratio : undefined
    },
  })
  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = box.current?.getBoundingClientRect()
    if (!rect) return
    document.documentElement.classList.add(styles.resizing)
    dragPointer(
      event,
      (e) => setRatio(Math.min(1 - SPLIT_MIN, Math.max(SPLIT_MIN, (e.clientX - rect.left) / rect.width))),
      () => document.documentElement.classList.remove(styles.resizing),
    )
  }
  return { box, ratio, startResize, reset: () => setRatio(0.5) }
}

function Contents({ path, content, view, onOpenFile }: {
  path: string
  content: FileContent
  view: View
  onOpenFile: (path: string) => void
}) {
  switch (content.kind) {
    case 'text':
      return isMarkdown(path) && view === 'preview' ? (
        <MarkdownView path={path} text={content.text} onOpenFile={onOpenFile} />
      ) : (
        <CodeView path={path} text={content.text} />
      )
    case 'folder':
      return <Notice icon={<Folder />} title="This is a folder" reveal={path} />
    case 'binary':
      return <Notice icon={<FileQuestion />} title="Not a text file" detail={formatSize(content.size)} reveal={path} />
    case 'tooLarge':
      return (
        <Notice icon={<FileText />} title="Too large to show" detail={`${formatSize(content.size)}, past the 5 MB Trike shows.`} reveal={path} />
      )
    case 'missing':
      return <Notice icon={<FileX />} title="Can’t read this file" detail="It may have been moved or deleted." />
  }
}

// The editor is large; it loads the first time a Markdown file's source is shown.
const MarkdownEditor = lazy(() => import('./markdown/MarkdownEditor').then((m) => ({ default: m.MarkdownEditor })))
