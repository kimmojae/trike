import { useState } from 'react'
import type { Change } from '../bridge'
import styles from './ImageChanges.module.css'

/** The changed images of a repo, above its diff, as GitHub shows them: what HEAD has beside
    what is on disk now. git only says an image's bytes changed, so the diff can't show them. */
export function ImageChanges({ files, top, stamp }: {
  files: Change[]
  top: string
  /** Changes when the changes are read again, so images on screen load again. */
  stamp: number
}) {
  return (
    <div className={styles.list}>
      {files.map((file) => (
        <section key={file.path} className={styles.change} data-image-change={file.path}>
          <header className={styles.header}>
            <span>{file.path.slice(top.length + 1)}</span>
            <span className={styles.status} data-status={file.status}>
              {file.status === 'added' ? 'New' : file.status === 'deleted' ? 'Deleted' : 'Changed'}
            </span>
          </header>
          <div className={styles.pair}>
            {file.status !== 'added' && <Side label="Before" src={url('head', file.path)} />}
            {file.status !== 'deleted' && <Side label="After" src={`${url('file', file.path)}?v=${stamp}`} />}
          </div>
        </section>
      ))}
    </div>
  )
}

function Side({ label, src }: { label: string; src: string }) {
  const [size, setSize] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  return (
    <figure className={styles.side}>
      <div className={styles.frame}>
        {failed ? (
          <span className={styles.missing}>Not available</span>
        ) : (
          <img
            src={src}
            alt=""
            onLoad={(e) => setSize(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`)}
            onError={() => setFailed(true)}
          />
        )}
      </div>
      <figcaption>
        {label}
        {size && <span> · {size}</span>}
      </figcaption>
    </figure>
  )
}

/** trike://file/… or trike://head/…, the path encoded as in a URL. */
function url(host: 'file' | 'head', path: string) {
  return `trike://${host}${path.split('/').map(encodeURIComponent).join('/')}`
}
