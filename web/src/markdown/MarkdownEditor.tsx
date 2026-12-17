import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { EditorSelection, EditorState, StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, drawSelection, highlightActiveLine, keymap, lineNumbers, type DecorationSet } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { markdown } from '@codemirror/lang-markdown'
import { tags as t } from '@lezer/highlight'
import { call, errorText } from '../bridge'
import { compile, matchAll } from '../find/domFind'
import type { FindQuery, FindResult } from '../find/FindBar'
import styles from './MarkdownEditor.module.css'

// A Markdown file's source (or an env file's, plain), editable (CodeMirror 6, which Obsidian uses too). It saves itself
// a moment after typing stops, and at once on ⌘S. The file may be edited meanwhile by an agent
// in Rex: unedited text follows the file, and edited text is saved only over what it was
// edited from (FileWriter.swift), so a change made meanwhile shows instead of being lost.

const SAVE_AFTER_MS = 600

// The texts written from here lately, by file, kept while the editor comes and goes (preview,
// source, another tab): the file holding one of them is our own save read back, however late,
// and never someone else's change. A read lags a save or two at most, so the last few are kept,
// and a file's are let go a minute after its editor closed, when no read of them is still coming.
const written = new Map<string, string[]>()
const KEEP_WRITTEN = 5
const FORGET_AFTER_MS = 60_000
const forgetting = new Map<string, ReturnType<typeof setTimeout>>()
const wrote = (path: string, text: string) =>
  written.set(path, [...(written.get(path) ?? []).slice(1 - KEEP_WRITTEN), text])
const ours = (path: string, text: string) => written.get(path)?.includes(text) ?? false
const keepWritten = (path: string) => {
  clearTimeout(forgetting.get(path))
  forgetting.delete(path)
}
const forgetWritten = (path: string) => {
  keepWritten(path)
  forgetting.set(path, setTimeout(() => {
    written.delete(path)
    forgetting.delete(path)
  }, FORGET_AFTER_MS))
}

type Match = { from: number; to: number }

// ⌘F's matches, marked in the text; the current one stronger.
const setMatches = StateEffect.define<{ matches: Match[]; current: number | undefined }>()
const matchMark = Decoration.mark({ class: 'cm-find' })
const currentMark = Decoration.mark({ class: 'cm-find-current' })
const findMarks = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, tr) {
    let next = marks.map(tr.changes)
    for (const effect of tr.effects)
      if (effect.is(setMatches)) {
        const { matches, current } = effect.value
        next = Decoration.set(matches.map((m, i) => (i === current ? currentMark : matchMark).range(m.from, m.to)))
      }
    return next
  },
  provide: (field) => EditorView.decorations.from(field),
})

// Markdown's marks (#, **, `, >) are quiet; what they mark takes the terminal's colours.
const markdownColours = HighlightStyle.define([
  { tag: t.heading, fontWeight: '600', color: 'rgb(var(--super-text))' },
  { tag: t.heading1, fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: [t.link, t.url], color: 'var(--super-tt-4)' },
  { tag: t.monospace, color: 'var(--super-tt-2)' },
  { tag: t.quote, color: 'rgb(var(--super-text-secondary))' },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: 'rgb(var(--super-text-tertiary))' },
])

// An env file's lines: `# a comment`, or `export KEY=value`, the key and value in the code
// view's colours. ⌘/ comments lines out with #.
const env = StreamLanguage.define<{ value: boolean }>({
  startState: () => ({ value: false }),
  token(stream, state) {
    if (stream.sol()) state.value = false
    // A # after a space ends the value: the rest is a comment.
    if (state.value && stream.match(/^\s+#.*/)) return 'comment'
    if (stream.sol() && stream.match(/^\s*#.*/)) return 'comment'
    if (stream.eatSpace()) return null
    if (!state.value) {
      if (stream.match(/^export\b/)) return 'keyword'
      if (stream.match(/^[^=\s#]+/)) return 'propertyName'
      if (stream.eat('=')) return (state.value = true), 'operator'
      stream.next()
      return null
    }
    stream.next()
    return 'string'
  },
  languageData: { commentTokens: { line: '#' } },
})

const envColours = HighlightStyle.define([
  { tag: t.comment, color: 'rgb(var(--super-text-tertiary))', fontStyle: 'italic' },
  { tag: t.keyword, color: 'var(--super-tt-5)' },
  { tag: t.propertyName, color: 'var(--super-tt-4)' },
  { tag: t.string, color: 'var(--super-tt-2)' },
])

// The editor in the Rex theme's colours, set like the code view beside it.
const theme = EditorView.theme({
  '&': { height: '100%', color: 'var(--super-tt-fg)', backgroundColor: 'transparent' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--code-font, ui-monospace), ui-monospace, Menlo, monospace', fontSize: 'calc(12px * var(--text-scale, 1))', lineHeight: 'calc(20px * var(--text-scale, 1))' },
  '.cm-content': { padding: '4px 24px 16px 0', caretColor: 'var(--super-accent)' },
  '.cm-cursor': { borderLeftColor: 'var(--super-accent)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--super-tt-selection) !important' },
  '.cm-gutters': { backgroundColor: 'transparent', border: 'none', color: 'rgb(var(--super-text-tertiary))' },
  // Line numbers in a 44px column, as in the code view.
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '44px', padding: '0 16px 0 0', boxSizing: 'border-box' },
  '.cm-activeLine': { backgroundColor: 'var(--super-hover)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'rgb(var(--super-text-secondary))' },
  '.cm-find': { backgroundColor: 'rgb(var(--super-warning) / 0.25)' },
  '.cm-find-current': { backgroundColor: 'rgb(var(--super-warning) / 0.6)' },
})

/** What the page beside the editor can ask of it. */
export type EditorControl = { toggleTask: (line: number, checked: boolean) => void }

export function MarkdownEditor({ path, text, plain, onSaved, onChange, control, find, onFindResult, findStep }: {
  path: string
  /** Plain text (an env file, .txt): no Markdown colours. */
  plain?: boolean
  /** The file as last read; it changes when the file changes on disk. */
  text: string
  /** Told what was written, so the preview shows it without waiting for the file to be read. */
  onSaved: (text: string) => void
  /** Told the text as it's typed, for the preview beside the editor. */
  onChange?: (text: string) => void
  /** Filled with what the preview beside the editor can ask of it. */
  control?: MutableRefObject<EditorControl | null>
  /** ⌘F's query, or null with the bar closed. */
  find: FindQuery | null
  onFindResult: (result: FindResult) => void
  /** Filled with the way to step through the matches, for ⌘G and the bar's arrows. */
  findStep: MutableRefObject<((direction: 'next' | 'previous') => void) | null>
}) {
  const parent = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  // What the file held when last read or written here: edits are saved only over it.
  const base = useRef(text)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const saving = useRef<Promise<void>>(Promise.resolve())
  const saved = useRef(onSaved)
  saved.current = onSaved
  const changed = useRef(onChange)
  changed.current = onChange
  // What the file holds now when it changed under edited text, until one or the other is kept.
  const [disk, setDisk] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const save = () => {
    clearTimeout(timer.current)
    // One save at a time, each over what the one before wrote.
    saving.current = saving.current.then(async () => {
      const v = view.current
      if (!v) return
      const doc = v.state.doc.toString()
      if (doc === base.current) return
      try {
        // Twice at most: the file may hold an earlier save of ours that we hadn't heard back.
        for (let attempt = 0; attempt < 2; attempt++) {
          wrote(path, doc)
          const result = await call<{ saved?: boolean; changed?: string }>('writeFile', { path, text: doc, expected: base.current })
          setProblem(null)
          if (result?.saved) {
            base.current = doc
            saved.current(doc)
            return
          }
          const now = result?.changed
          if (typeof now !== 'string') return
          if (now === doc || ours(path, now)) {
            base.current = now
            if (now === doc) return
            continue
          }
          setDisk(now)
          return
        }
      } catch (error) {
        setProblem(errorText(error))
      }
    })
  }
  const latestSave = useRef(save)
  latestSave.current = save

  /** Puts `next` in place of the text, keeping the caret where it can. */
  const replace = (next: string) => {
    const v = view.current
    if (!v) return
    const head = Math.min(v.state.selection.main.head, next.length)
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: next }, selection: EditorSelection.cursor(head) })
  }

  // ⌘F: every match of the query in the text, the current one selected and in view.
  const matches = useRef<Match[]>([])
  const current = useRef<number | undefined>(undefined)
  const findRef = useRef(find)
  findRef.current = find
  const report = useRef(onFindResult)
  report.current = onFindResult

  const show = (index: number | undefined, select: boolean) => {
    const v = view.current
    if (!v) return
    current.current = index
    const match = index === undefined ? undefined : matches.current[index]
    v.dispatch({
      effects: setMatches.of({ matches: matches.current, current: index }),
      ...(select && match ? { selection: EditorSelection.single(match.from, match.to), scrollIntoView: true } : {}),
    })
    report.current({ count: matches.current.length, current: index })
  }

  /** Finds the query again; `keep` holds the place, as when the text changes under the bar. */
  const runFind = (keep: boolean) => {
    const v = view.current
    const query = findRef.current
    if (!v) return
    const pattern = query && compile(query)
    if (!pattern || pattern === 'invalid') {
      matches.current = []
      v.dispatch({ effects: setMatches.of({ matches: [], current: undefined }) })
      current.current = undefined
      report.current({ count: 0, current: undefined, invalid: pattern === 'invalid' })
      return
    }
    const found = matchAll(pattern, v.state.doc.toString()).map(([from, to]) => ({ from, to }))
    matches.current = found
    let index: number | undefined
    if (found.length) {
      if (keep && current.current !== undefined) index = Math.min(current.current, found.length - 1)
      else if (query.at !== undefined) index = Math.min(query.at, found.length - 1)
      else {
        const from = v.state.selection.main.from
        index = Math.max(0, found.findIndex((f) => f.from >= from))
      }
    }
    show(index, !keep)
  }
  const latestFind = useRef(runFind)
  latestFind.current = runFind

  // A task's checkbox clicked in the preview beside the editor: its box in the text is ticked,
  // and saved with the rest.
  if (control)
    control.current = {
      toggleTask: (line, checked) => {
        const v = view.current
        if (!v || line < 0 || line >= v.state.doc.lines) return
        const row = v.state.doc.line(line + 1)
        const box = /^([ \t>]*(?:[-*+]|\d{1,9}[.)])[ \t]+)\[[ xX]\]/.exec(row.text)
        if (!box) return
        const at = row.from + box[1].length + 1
        v.dispatch({ changes: { from: at, to: at + 1, insert: checked ? 'x' : ' ' } })
      },
    }

  findStep.current = (direction) => {
    const n = matches.current.length
    if (!n) return
    const from = current.current ?? (direction === 'next' ? -1 : 0)
    show((from + (direction === 'next' ? 1 : -1) + n) % n, true)
  }

  // The editor, once per file.
  useEffect(() => {
    base.current = text
    setDisk(null)
    keepWritten(path)
    const v = new EditorView({
      parent: parent.current!,
      state: EditorState.create({
        doc: text,
        extensions: [
          lineNumbers(),
          history(),
          drawSelection(),
          highlightActiveLine(),
          EditorView.lineWrapping,
          ...(!plain ? [markdown(), syntaxHighlighting(markdownColours)]
            : /(^|\/)\.env/.test(path) ? [env, syntaxHighlighting(envColours)] : []),
          theme,
          findMarks,
          keymap.of([
            { key: 'Mod-s', preventDefault: true, run: () => (latestSave.current(), true) },
            indentWithTab,
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            if (!update.docChanged) return
            changed.current?.(update.state.doc.toString())
            clearTimeout(timer.current)
            timer.current = setTimeout(() => latestSave.current(), SAVE_AFTER_MS)
            if (findRef.current) latestFind.current(true)
          }),
        ],
      }),
    })
    view.current = v
    return () => {
      // Edits not saved yet are saved as the file is left.
      clearTimeout(timer.current)
      const doc = v.state.doc.toString()
      if (doc !== base.current) {
        wrote(path, doc)
        call('writeFile', { path, text: doc, expected: base.current }).then(() => saved.current(doc), () => {})
      }
      v.destroy()
      view.current = null
      forgetWritten(path)
    }
  }, [path])

  // The file changed on disk: unedited text follows it; edited text shows it beside.
  useEffect(() => {
    const v = view.current
    if (!v || text === base.current || ours(path, text)) return
    const doc = v.state.doc.toString()
    if (doc === text) base.current = text
    else if (doc === base.current) {
      base.current = text
      replace(text)
    } else setDisk(text)
  }, [text])

  useEffect(() => latestFind.current(false), [find])

  return (
    <div className={styles.root}>
      {disk !== null && (
        <div className={styles.banner}>
          <span>This file changed on disk while you were editing it.</span>
          <button
            onClick={() => {
              base.current = disk
              replace(disk)
              setDisk(null)
            }}
          >
            Use the File on Disk
          </button>
          <button
            className={styles.primary}
            onClick={() => {
              base.current = disk
              setDisk(null)
              save()
            }}
          >
            Keep My Edits
          </button>
        </div>
      )}
      {problem && <div className={styles.banner}>Couldn’t save: {problem}</div>}
      <div className={styles.editor} ref={parent} />
    </div>
  )
}
