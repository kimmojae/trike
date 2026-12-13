import { useEffect, useState } from 'react'
import { call, on, type Changes } from '../bridge'
import { coalesce } from '../coalesce'

/** The changes of the repo at `root`, read again whenever files under it change. */
export function useChanges(root: string | null): Changes | null {
  const [changes, setChanges] = useState<Changes | null>(null)

  useEffect(() => {
    setChanges(null)
    if (!root) return
    let live = true
    const read = coalesce(() => call<Changes | null>('gitChanges', root).then((c) => live && setChanges(c)))
    read()
    const off = on('fsChanged', ({ item }) => item === root && read())
    return () => {
      live = false
      off()
    }
  }, [root])

  return changes
}
