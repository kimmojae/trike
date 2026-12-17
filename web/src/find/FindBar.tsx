import { useEffect, useRef, type Ref } from 'react'
import {
  ArrowDown as NextIcon,
  ArrowUp as PreviousIcon,
  CaseSensitive as CaseIcon,
  Regex as RegexIcon,
  WholeWord as WordIcon,
  X as CloseIcon,
} from 'lucide-react'
import styles from './FindBar.module.css'

export type FindQuery = {
  text: string
  caseSensitive: boolean
  wholeWord: boolean
  regex: boolean
  /** The match to start at rather than the first in view: a line picked in ⇧⌘F's results. */
  at?: number
}

/** Where the search stands, for the count beside the field. */
export type FindResult = {
  count: number
  /** Zero-based; undefined when no match is current. */
  current: number | undefined
  /** null when the view can't count, as a native web view can't. */
  found?: boolean | null
  invalid?: boolean
  searching?: boolean
}

/** ⌘F's bar, as in VS Code: the query, its options, the count, previous and next. */
export function FindBar({ query, result, focus, onQuery, onNavigate, onClose, inputRef, panelRef, textOnly, inline }: {
  query: FindQuery
  result: FindResult
  /** Changes when ⌘F is pressed again, to bring the caret back to the field. */
  focus?: number
  onQuery: (patch: Partial<FindQuery>) => void
  onNavigate: (direction: 'next' | 'previous') => void
  onClose: () => void
  inputRef?: Ref<HTMLInputElement>
  panelRef?: Ref<HTMLDivElement>
  /** Only plain text and case: whole words and patterns aren't offered. */
  textOnly?: boolean
  /** A row of its own above the content, rather than floating over it. */
  inline?: boolean
}) {
  const own = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    own.current?.focus()
    own.current?.select()
  }, [focus])

  const setInput = (node: HTMLInputElement | null) => {
    own.current = node
    if (typeof inputRef === 'function') inputRef(node)
    else if (inputRef) inputRef.current = node
  }

  // A view that can't count says only whether there was a match.
  const counts = result.found === undefined
  const none = result.invalid || (counts ? result.count === 0 : result.found === false)
  const status = !query.text || result.searching
    ? ''
    : result.invalid
      ? 'Invalid pattern'
      : none
        ? 'No results'
        : counts
          ? `${result.current === undefined ? '?' : result.current + 1} of ${result.count}`
          : ''

  return (
    <div className={inline ? `${styles.bar} ${styles.inline}` : styles.bar} ref={panelRef} data-no-drag>
      <input
        ref={setInput}
        className={query.text && none ? styles.none : undefined}
        placeholder="Find"
        value={query.text}
        spellCheck={false}
        onChange={(e) => onQuery({ text: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            onNavigate(e.shiftKey ? 'previous' : 'next')
          } else if (e.key === 'Escape') {
            e.preventDefault()
            onClose()
          }
        }}
      />
      <div className={styles.options}>
        <FindOptions query={query} onQuery={onQuery} on={styles.on} textOnly={textOnly} />
      </div>
      <span className={styles.count}>{status}</span>
      <div className={styles.buttons}>
        <button title="Previous Match (⇧⌘G)" disabled={!query.text || none} onClick={() => onNavigate('previous')}>
          <PreviousIcon />
        </button>
        <button title="Next Match (⌘G)" disabled={!query.text || none} onClick={() => onNavigate('next')}>
          <NextIcon />
        </button>
        <button title="Close (Esc)" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
    </div>
  )
}

/** The query's options as toggles, as VS Code has them beside the field: case, whole words and
    patterns. A click leaves the caret in the field. `on` is the class of one turned on. */
export function FindOptions({ query, onQuery, on, textOnly }: {
  query: FindQuery
  onQuery: (patch: Partial<FindQuery>) => void
  on: string
  /** Case alone. */
  textOnly?: boolean
}) {
  const toggle = (name: 'caseSensitive' | 'wholeWord' | 'regex', title: string, Icon: typeof CaseIcon) => (
    <button
      className={query[name] ? on : undefined}
      title={title}
      aria-pressed={query[name]}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onQuery({ [name]: !query[name] })}
    >
      <Icon />
    </button>
  )
  return (
    <>
      {toggle('caseSensitive', 'Match Case', CaseIcon)}
      {!textOnly && toggle('wholeWord', 'Match Whole Word', WordIcon)}
      {!textOnly && toggle('regex', 'Use Regular Expression', RegexIcon)}
    </>
  )
}

/** A query with nothing typed and no option on. */
export const blankQuery: FindQuery = { text: '', caseSensitive: false, wholeWord: false, regex: false }

/** The query ⌘F opens with: the selected text when there is a line of it, else the last one. */
let lastQuery = blankQuery

export function initialQuery(): FindQuery {
  const selected = window.getSelection()?.toString() ?? ''
  if (selected && !selected.includes('\n') && selected.length < 200) lastQuery = { ...lastQuery, text: selected }
  return lastQuery
}

export function rememberQuery(query: FindQuery) {
  lastQuery = query
}
