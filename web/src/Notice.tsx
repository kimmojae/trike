import type { ReactNode } from 'react'
import { call } from './bridge'
import styles from './Notice.module.css'

/** Why a file can't be shown, in the middle of the card: an icon, what happened, and the
    way to the file in Finder when there is one. */
export function Notice({ icon, title, detail, reveal }: {
  icon: ReactNode
  title: string
  detail?: string
  /** A file to show in Finder. */
  reveal?: string
}) {
  return (
    <div className={styles.notice}>
      <div className={styles.icon}>{icon}</div>
      <p className={styles.title}>{title}</p>
      {detail && <p className={styles.detail}>{detail}</p>}
      {reveal && (
        <button className={styles.action} onClick={() => call('revealInFinder', reveal)}>
          Reveal in Finder
        </button>
      )}
    </div>
  )
}
