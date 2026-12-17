import { useEffect, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import styles from './Settings.module.css'

// The pieces Settings' pages are made of, as Rex's are.

/** A text field that saves when it is left or return is pressed, with a check beside it for a
    moment once it has. */
export function Address({ value, placeholder, onSave }: { value: string; placeholder: string; onSave: (text: string) => void }) {
  const [text, setText] = useState(value)
  const [saved, setSaved] = useState(false)
  useEffect(() => setText(value), [value])
  useEffect(() => {
    if (!saved) return
    const hide = setTimeout(() => setSaved(false), 1600)
    return () => clearTimeout(hide)
  }, [saved])
  return (
    <div className={styles.fieldWrap}>
      <Check className={saved ? `${styles.saved} ${styles.shown}` : styles.saved} size={14} strokeWidth={2.25} aria-label="Saved" />
      <input
        className={styles.field}
        value={text}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (text.trim() === value) return
          onSave(text)
          setSaved(true)
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </div>
  )
}

/** An on/off switch, as in Rex's Settings. */
export function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      className={on ? `${styles.switch} ${styles.on}` : styles.switch}
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
    />
  )
}

export function Group({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.group}>
      <h2>{title}</h2>
      <div className={styles.box}>{children}</div>
    </section>
  )
}

export function Row({ title, icon, indent, detail, children }: {
  title: string
  /** An app's icon before the title. */
  icon?: string | null
  /** Under the row above, its title lined up with that row's beside its icon. */
  indent?: boolean
  detail?: string
  children: ReactNode
}) {
  return (
    <div className={indent ? `${styles.row} ${styles.indent}` : styles.row}>
      {icon && <img className={styles.rowIcon} src={icon} alt="" />}
      <div>
        <div className={styles.rowTitle}>{title}</div>
        {detail && <div className={styles.rowDetail}>{detail}</div>}
      </div>
      {children}
    </div>
  )
}

/** A space's name as its title, edited in place: saved when left or on return. */
export function NameField({ value, onSave }: { value: string; onSave: (name: string) => void }) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  return (
    <input
      className={styles.nameField}
      value={text}
      spellCheck={false}
      aria-label="Name"
      onChange={(event) => setText(event.target.value)}
      onBlur={() => (text.trim() && text.trim() !== value ? onSave(text) : setText(value))}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
    />
  )
}
