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
    // The first lines show coloured as soon as they are, the rest as each part follows.
    const onPart = (lines: Token[][]) => {
      if (!current) return
      clearTimeout(timer)
      setColored(lines)
    }
    const abort = new AbortController()
    colorize(code, { path }, onPart, abort.signal).then((result) => {
      if (!current) return
      clearTimeout(timer)
      if (result) setColored(result)
      else setShowPlain(true)
    })
    return () => {
      current = false
      clearTimeout(timer)
      abort.abort()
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

type BlockProps = { start: number; lines: string[]; tokens: Token[][] | null }

const Block = memo(function Block({ start, lines, tokens }: BlockProps) {
  return (
    <div className={styles.block} style={{ containIntrinsicBlockSize: `calc(${lines.length} * 20px * var(--text-scale, 1))` }}>
      {lines.map((line, i) => (
        <div className={styles.line} key={i}>
          <span className={styles.number} data-find-skip>{start + i + 1}</span>
          <span className={styles.text}>{tokens?.[i] ? tokens[i].map(renderToken) : line}</span>
        </div>
      ))}
    </div>
  )
}, sameBlock)

// A block draws again only when its own lines or colours changed, not as later parts of a long
// file arrive (each part comes as a new array of the same line arrays).
function sameBlock(a: BlockProps, b: BlockProps) {
  const same = <T,>(x: T[] | null, y: T[] | null) => x === y || (!!x && !!y && x.length === y.length && x.every((v, i) => v === y[i]))
  return a.start === b.start && same(a.lines, b.lines) && same(a.tokens, b.tokens)
}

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
