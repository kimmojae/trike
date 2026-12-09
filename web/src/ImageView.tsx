import { useEffect, useState } from 'react'
import { on } from './bridge'
import { fileURL, formatSize } from './files'
import { Notice } from './Notice'
import styles from './ImageView.module.css'
import { ImageOff } from 'lucide-react'

export const isImage = (path: string) => /\.(png|jpe?g|gif|webp|avif|bmp|ico|tiff?|heic|svg)$/i.test(path)

/** An image file, fitted to the card on a checkerboard, as Preview shows it; a click shows it at
    its own size. It loads again when the file changes. */
export function ImageView({ path, size }: { path: string; size: number | null }) {
  const [fit, setFit] = useState(true)
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null)
  const [version, setVersion] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => on('fsChanged', ({ paths }) => paths.includes(path) && setVersion((v) => v + 1)), [path])

  const src = fileURL(path, 'file', version)

  if (failed) return <Notice icon={<ImageOff />} title="Can’t show this image" detail="The file may be damaged, or in a format WebKit can’t draw." reveal={path} />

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
