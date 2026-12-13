/** `run` for a burst of changes: while it is running, calls wait and it runs once more after,
    so a checkout's thousand file events ask git twice rather than a thousand times. */
export function coalesce(run: () => Promise<unknown>): () => void {
  let running = false
  let again = false
  const go = () => {
    if (running) {
      again = true
      return
    }
    running = true
    run().finally(() => {
      running = false
      if (again) {
        again = false
        go()
      }
    })
  }
  return go
}
