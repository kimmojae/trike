import type { CSSProperties } from 'react'
import styles from './SFSymbol.module.css'

/** An SF Symbol by name, drawn by the shell (trike://symbol) and painted in the text colour,
    for the few controls that should look exactly like Rex's, such as the sidebar button. The
    rest are Lucide icons. `trike` is Trike's logo, grey as on the empty card. */
export function SFSymbol({ name, size = 16 }: { name: string; size?: number }) {
  if (name === 'trike') return <img className={styles.logo} src="logo.png" width={size} height={size} alt="" />
  const style = { '--symbol': `url("trike://symbol/${name}")`, width: size, height: size } as CSSProperties
  return <span className={styles.symbol} style={style} aria-hidden />
}
