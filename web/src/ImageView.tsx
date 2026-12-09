import { useEffect, useState } from 'react'
import { on } from './bridge'
import styles from './ImageView.module.css'

export const isImage = (path: string) => /\.(png|jpe?g|gif|webp|avif|bmp|ico|tiff?|heic|svg)$/i.test(path)

/** An image file, fitted to the card on a checkerboard, as Preview shows it; a click shows it at
    its own size. It loads again when the file changes. */
export function ImageView({ path, size }: { path: string; size: number | null }) {
  const [fit, setFit] = useState(true)
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null)
  const [version, setVersion] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => on('fsChanged', ({ paths }) => paths.includes(path) && setVersion((v) => v + 1)), [path])

  // The shell serves images as trike://file/…, a path encoded as in a URL.
  const src = `trike://file${path.split('/').map(encodeURIComponent).join('/')}${version ? `?v=${version}` : ''}`

  if (failed) return <p className={styles.note}>Can’t show this image.</p>

  return (
    <div className={styles.view}>
      <div className={fit ? `${styles.stage} ${styles.fit}` : styles.stage}>
        <img
          src={src}
          alt=""
          className={styles.image}
          title={fit ? 'Show at Actual Size' : 'Fit to Window'}
          onClick={() => setFit((f) => !f)}
          onLoad={(e) => setNatural({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
          onError={() => setFailed(true)}
        />
      </div>
      <div className={styles.info}>
        {natural && `${natural.width} × ${natural.height}`}
        {natural && size !== null && ' · '}
        {size !== null && formatSize(size)}
      </div>
    </div>
  )
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
