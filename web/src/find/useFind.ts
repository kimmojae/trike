import { useEffect, useRef, useState } from 'react'
import { call, on } from '../bridge'
import { initialQuery, rememberQuery, type FindQuery, type FindResult } from './FindBar'

/** ⌘F's state for one view: whether the bar is open, its query, and ⌘F, ⌘G, ⇧⌘G from the
    menu. `navigate` is the view's own way of stepping through its matches; `request` opens the
    bar at a match, as a line picked in ⌘⇧F's results does. */
export function useFind(navigate: (direction: 'next' | 'previous') => void, request: { query: FindQuery; index: number } | null) {
  const [query, setQuery] = useState<FindQuery | null>(null)
  const [focus, setFocus] = useState(0)
  const step = useRef(navigate)
  step.current = navigate

  useEffect(
    () =>
      on('find', (action) => {
        if (action === 'open') {
          setQuery((q) => q ?? initialQuery())
          setFocus((n) => n + 1)
        } else step.current(action)
      }),
    [],
  )

  useEffect(() => {
    if (request) setQuery({ ...request.query, at: request.index })
  }, [request])

  const update = (patch: Partial<FindQuery>) =>
    setQuery((q) => {
      const { at: _, ...rest } = q ?? initialQuery()
      const next = { ...rest, ...patch }
      rememberQuery(next)
      return next
    })

  return { query, focus, update, close: () => setQuery(null) }
}

/** Finds in a native web view (an HTML file shown rendered), which says only whether it
    found the text, not how often. */
export function useNativeFind(key: string, query: FindQuery | null) {
  const [found, setFound] = useState<boolean | null>(null)
  const text = query?.text ?? ''
  const caseSensitive = query?.caseSensitive ?? false

  const find = (backwards: boolean) =>
    call<boolean>('findInPage', { key, text, caseSensitive, backwards }).then((hit) => setFound(!!hit))

  useEffect(() => {
    setFound(null)
    if (text) find(false)
  }, [key, text, caseSensitive])

  const result: FindResult = { count: 0, current: undefined, found: text ? found : null }
  return { result, navigate: (direction: 'next' | 'previous') => text && find(direction === 'previous') }
}
