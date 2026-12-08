import { useEffect, useState } from 'react'
import { call, on, type FileContent } from './bridge'
import { CodeView } from './code/CodeView'
import { MarkdownView } from './markdown/MarkdownView'
import { HtmlPreview } from './HtmlPreview'
import styles from './FilePane.module.css'

export type View = 'preview' | 'source'

export const isMarkdown = (path: string) => /\.(md|markdown|mdown|mkd)$/i.test(path)
export const isHtml = (path: string) => /\.html?$/i.test(path)
/** Files shown rendered by default, with their source a click away. */
export const isRendered = (path: string) => isMarkdown(path) || isHtml(path)

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** The card's body for one file: where it is, then its contents. */
export function FilePane({ path, root, view, covered, onOpenFile }: {
  path: string
  /** The open folder the file is in, if any: the crumbs start there. */
  root: string | null
  view: View
  /** Something lies over the card (⌘P), so a rendered HTML page steps aside. */
  covered: boolean
  onOpenFile: (path: string) => void
}) {
  const [content, setContent] = useState<FileContent | null>(null)

  // Read again when the file changes on disk, as editors do.
  useEffect(() => {
    let current = true
    const read = () => call<FileContent>('readFile', path).then((c) => current && setContent(c))
    read()
    const off = on('fsChanged', ({ paths }) => paths.includes(path) && read())
    return () => {
      current = false
      off()
    }
  }, [path])

  const inRoot = root !== null && path.startsWith(root + '/')
  const parts = (inRoot ? path.slice(root.length) : path).split('/').filter(Boolean)
  const crumbs = inRoot ? parts.slice(0, -1) : parts.slice(-4, -1)

  return (
    <>
      <div className={styles.crumbs} title={path}>
        {!inRoot && parts.length > 4 && <span>… ›</span>}
        {crumbs.map((part, i) => (
          <span key={i}>{part} ›</span>
        ))}
        <span className={styles.current}>{parts.at(-1)}</span>
      </div>
      <div className={styles.body}>
        {isHtml(path) && view === 'preview' ? (
          <HtmlPreview path={path} readAccess={root ?? path.slice(0, path.lastIndexOf('/'))} covered={covered} />
        ) : (
          content && <Contents path={path} content={content} view={view} onOpenFile={onOpenFile} />
        )}
      </div>
    </>
  )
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
      return <p className={styles.note}>This is a folder.</p>
    case 'binary':
      return <p className={styles.note}>Not a text file ({formatSize(content.size)}).</p>
    case 'tooLarge':
      return <p className={styles.note}>Too large to show ({formatSize(content.size)}).</p>
    case 'missing':
      return <p className={styles.note}>Can’t read this file. It may have been moved or deleted.</p>
  }
}
