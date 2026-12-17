import { useEffect, useState } from 'react'

/** State kept in localStorage under `key`, so it carries over to the next launch. `parse` turns
    what was saved back into a value (undefined, or throwing, falls back to `initial`) and
    `serialize` the other way; both are JSON unless given. Storage that can't be read or written,
    as in a private window, is passed over. */
export function useStored<T>(
  key: string,
  initial: T,
  { parse, serialize }: { parse?: (saved: string) => T | undefined; serialize?: (value: T) => string } = {},
) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      if (saved === null) return initial
      return (parse ? parse(saved) : (JSON.parse(saved) as T)) ?? initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, serialize ? serialize(value) : JSON.stringify(value))
    } catch {}
  }, [key, value])
  return [value, setValue] as const
}

// Setters of the records kept by folder, to let go of folders no longer open or recent.
const byFolder = new Set<(keep: Set<string>) => void>()

/** `useStored` for a record keyed by folder (a tree, a mode, browser tabs), which drops the
    folders `forgetFolders` isn't told to keep. */
export function useStoredByFolder<T>(
  key: string,
  options?: { parse?: (saved: string) => Record<string, T> | undefined; serialize?: (value: Record<string, T>) => string },
) {
  const [value, setValue] = useStored<Record<string, T>>(key, {}, options)
  useEffect(() => {
    const forget = (keep: Set<string>) =>
      setValue((all) => {
        const gone = Object.keys(all).filter((folder) => !keep.has(folder))
        if (!gone.length) return all
        const rest = { ...all }
        gone.forEach((folder) => delete rest[folder])
        return rest
      })
    byFolder.add(forget)
    return () => void byFolder.delete(forget)
  }, [])
  return [value, setValue] as const
}

/** Once the shell has said what is open and recent at launch, what was kept for other folders goes,
    so these records don't grow with every folder ever opened. */
export function forgetFolders(keep: Set<string>) {
  byFolder.forEach((forget) => forget(keep))
}
