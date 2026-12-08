import { memo, useEffect, useMemo, useState } from 'react'
import type { Token } from './highlight'
import { cached, colorize } from './colorize'
import styles from './CodeView.module.css'

// Lines go in blocks the browser can skip laying out while they are off screen, so a file
// of tens of thousands of lines still opens and scrolls.
const BLOCK = 200
// How long to wait for colours before showing the text uncoloured, so a file appears once,
// coloured, instead of flashing white.
const PLAIN_AFTER_MS = 150

export function CodeView({ path, text }: { path: string; text: string }) {
  const code = useMemo(() => text.replace(/\r\n?/g, '\n').replace(/\n$/, ''), [text])
  const lines = useMemo(() => code.split('\n'), [code])
  const [colored, setColored] = useState<Token[][] | null>(() => cached(code, { path }))
  const [showPlain, setShowPlain] = useState(false)

  useEffect(() => {
    const hit = cached(code, { path })
    setColored(hit)
    if (hit) return
    let current = true
    const timer = setTimeout(() => setShowPlain(true), PLAIN_AFTER_MS)
    colorize(code, { path }).then((result) => {
      if (!current) return
      clearTimeout(timer)
      if (result) setColored(result)
      else setShowPlain(true)
    })
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [code, path])

  if (!colored && !showPlain) return <div className={styles.code} data-find />

  const blocks = []
  for (let start = 0; start < lines.length; start += BLOCK) {
    blocks.push(
      <Block
        key={start}
        start={start}
        lines={lines.slice(start, start + BLOCK)}
        tokens={colored?.slice(start, start + BLOCK) ?? null}
      />,
    )
  }
  return <div className={styles.code} data-find>{blocks}</div>
}

const Block = memo(function Block({ start, lines, tokens }: { start: number; lines: string[]; tokens: Token[][] | null }) {
  return (
    <div className={styles.block} style={{ containIntrinsicBlockSize: `${lines.length * 20}px` }}>
      {lines.map((line, i) => (
        <div className={styles.line} key={i}>
          <span className={styles.number} data-find-skip>{start + i + 1}</span>
          <span className={styles.text}>{tokens?.[i] ? tokens[i].map(renderToken) : line}</span>
        </div>
      ))}
    </div>
  )
})

function renderToken([text, color, font]: Token, i: number) {
  return (
    <span
      key={i}
      style={{
        color,
        fontStyle: font & 1 ? 'italic' : undefined,
        fontWeight: font & 2 ? 600 : undefined,
        textDecoration: font & 4 ? 'underline' : undefined,
      }}
    >
      {text}
    </span>
  )
}
