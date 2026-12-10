import type { ReactNode } from 'react'
import { call } from './bridge'
import styles from './Notice.module.css'

/** Why something can't be shown, in the middle of the card: an icon, what happened, and
    what to do about it, such as the way to the file in Finder. */
export function Notice({ icon, title, detail, reveal, children }: {
  icon: ReactNode
  title: string
  detail?: string
  /** A file to show in Finder. */
  reveal?: string
  /** Other things to do, as NoticeButtons. */
  children?: ReactNode
}) {
  return (
    <div className={styles.notice}>
      <div className={styles.icon}>{icon}</div>
      <p className={styles.title}>{title}</p>
      {detail && <p className={styles.detail}>{detail}</p>}
      {(reveal || children) && (
        <div className={styles.actions}>
          {children}
          {reveal && <NoticeButton onClick={() => call('revealInFinder', reveal)}>Reveal in Finder</NoticeButton>}
        </div>
      )}
    </div>
  )
}

/** A button under a Notice; the first thing to do is `primary`, in the accent. */
export function NoticeButton({ primary, disabled, onClick, children }: {
  primary?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button className={primary ? `${styles.action} ${styles.primary}` : styles.action} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}
