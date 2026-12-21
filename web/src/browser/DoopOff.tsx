import { useEffect, useRef, useState } from 'react'
import { Palette } from 'lucide-react'
import { call } from '../bridge'
import { Notice, NoticeButton } from '../Notice'

/** How long DoopBox gets to start Doop before the card stops waiting. */
const START_TIMEOUT = 60_000

/** The Design mode when its Doop doesn't answer, which says so rather than a bare connection
    error. A local Doop can be started by opening DoopBox; the canvas then loads by itself. */
export function DoopOff({ doop, doopBox, loading, retry }: {
  doop: string
  /** Whether DoopBox is installed. */
  doopBox: boolean
  /** A try is still loading: a Doop just started can take a while to answer the first. */
  loading: boolean
  /** Loads the canvas again. */
  retry: () => void
}) {
  const [starting, setStarting] = useState(false)
  const [late, setLate] = useState(false)
  const host = new URL(doop).host
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host)

  // Asks again until Doop answers, which takes this card away, or the wait runs out; never over
  // a try still loading, which would cancel it.
  const busy = useRef(loading)
  busy.current = loading
  useEffect(() => {
    if (!starting) return
    const poll = setInterval(() => busy.current || retry(), 1500)
    const stop = setTimeout(() => {
      setStarting(false)
      setLate(true)
    }, START_TIMEOUT)
    return () => {
      clearInterval(poll)
      clearTimeout(stop)
    }
  }, [starting])

  const detail = starting
    ? `Waiting for DoopBox to start it at ${host}…`
    : late
      ? `DoopBox didn’t start Doop in time. Check DoopBox, then try again.`
      : local && !doopBox
        ? `Nothing answers at ${host}. Start Doop, then try again.`
        : `Nothing answers at ${host}.`

  return (
    <Notice icon={<Palette />} title={starting ? 'Starting Doop' : 'Doop isn’t running'} detail={detail}>
      {local && doopBox && (
        <NoticeButton
          primary
          disabled={starting}
          onClick={() => {
            call('openDoopBox')
            setLate(false)
            setStarting(true)
          }}
        >
          {starting ? 'Opening DoopBox…' : 'Open DoopBox'}
        </NoticeButton>
      )}
      <NoticeButton onClick={retry}>Try Again</NoticeButton>
    </Notice>
  )
}
