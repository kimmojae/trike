import { useEffect, useState } from 'react'
import { call, type FileContent } from './bridge'
import { CodeView } from './code/CodeView'
import { MarkdownView } from './markdown/MarkdownView'
import styles from './FilePane.module.css'

export type View = 'preview' | 'source'

export const isMarkdown = (path: string) => /\.(md|markdown|mdown|mkd)$/i.test(path)

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** The card's body for one open item: where it is, then its contents. */
export function FilePane({ path, view }: { path: string; view: View }) {
  const [content, setContent] = useState<FileContent | null>(null)

  useEffect(() => {
    let current = true
    call<FileContent>('readFile', path).then((c) => current && setContent(c))
    return () => {
      current = false
    }
  }, [path])

  const parts = path.split('/').filter(Boolean)
  const crumbs = parts.slice(-4, -1)

  return (
    <>
      <div className={styles.crumbs} title={path}>
        {parts.length > 4 && <span>… ›</span>}
        {crumbs.map((part, i) => (
          <span key={i}>{part} ›</span>
        ))}
        <span className={styles.current}>{parts.at(-1)}</span>
      </div>
      <div className={styles.body}>{content && <Contents path={path} content={content} view={view} />}</div>
    </>
  )
}

function Contents({ path, content, view }: { path: string; content: FileContent; view: View }) {
  switch (content.kind) {
    case 'text':
      return isMarkdown(path) && view === 'preview' ? (
        <MarkdownView path={path} text={content.text} />
      ) : (
        <CodeView path={path} text={content.text} />
      )
    case 'folder':
      return <p className={styles.note}>폴더예요. 파일 트리는 곧 들어와요.</p>
    case 'binary':
      return <p className={styles.note}>텍스트가 아닌 파일이에요 ({formatSize(content.size)}).</p>
    case 'tooLarge':
      return <p className={styles.note}>파일이 너무 커서 보여 주지 않아요 ({formatSize(content.size)}).</p>
    case 'missing':
      return <p className={styles.note}>파일을 읽을 수 없어요. 지워졌거나 옮겨졌을 수 있어요.</p>
  }
}
