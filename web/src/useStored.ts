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
