import { useEffect, useState } from 'react'
import { call, type Changes } from '../bridge'

/** The changes of the repo at `root`, read again whenever the window comes back to the front. */
export function useChanges(root: string | null): Changes | null {
  const [changes, setChanges] = useState<Changes | null>(null)

  useEffect(() => {
    setChanges(null)
    if (!root) return
    let live = true
    const read = () => call<Changes | null>('gitChanges', root).then((c) => live && setChanges(c))
    read()
    window.addEventListener('focus', read)
    return () => {
      live = false
      window.removeEventListener('focus', read)
    }
  }, [root])

  return changes
}
