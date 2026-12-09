import { useEffect, useRef, useState } from 'react'
import { AudioLines, Pause, Play } from 'lucide-react'
import { on } from './bridge'
import styles from './AudioView.module.css'

export const isAudio = (path: string) => /\.(mp3|m4a|aac|wav|aiff?|flac|ogg|opus|caf)$/i.test(path)

/** An audio file with a player in the theme's colours, as Quick Look only puts a grey note and a
    thin bar on it. Space plays and pauses. It loads again when the file changes. */
export function AudioView({ path, size }: { path: string; size: number | null }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => on('fsChanged', ({ paths }) => paths.includes(path) && setVersion((v) => v + 1)), [path])

  const toggle = () => {
    const el = audio.current
    if (el) el.paused ? el.play() : el.pause()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement
      if (target.isContentEditable || target.closest('input, textarea, button')) return
      event.preventDefault()
      toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The shell serves the file as trike://file/…, a path encoded as in a URL.
  const src = `trike://file${path.split('/').map(encodeURIComponent).join('/')}${version ? `?v=${version}` : ''}`
  const name = path.slice(path.lastIndexOf('/') + 1)

  return (
    <div className={styles.view}>
      <div className={styles.tile}>
        <AudioLines size={28} strokeWidth={1.5} />
      </div>
      <div className={styles.name}>{name}</div>
      <div className={styles.meta}>
        {duration > 0 && clock(duration)}
        {duration > 0 && size !== null && ' · '}
        {size !== null && formatSize(size)}
      </div>
      {failed ? (
        <p className={styles.note}>Can’t play this file.</p>
      ) : (
        <div className={styles.player}>
          <button className={styles.play} title={playing ? 'Pause (Space)' : 'Play (Space)'} onClick={toggle}>
            {playing ? <Pause size={14} fill="currentColor" strokeWidth={0} /> : <Play size={14} fill="currentColor" strokeWidth={0} />}
          </button>
          <span className={styles.time}>{clock(time)}</span>
          <input
            className={styles.seek}
            type="range"
            min={0}
            max={duration || 1}
            step="any"
            value={time}
            style={{ '--progress': `${duration ? (time / duration) * 100 : 0}%` } as React.CSSProperties}
            onChange={(e) => {
              if (audio.current) audio.current.currentTime = Number(e.target.value)
              setTime(Number(e.target.value))
            }}
          />
          <span className={styles.time}>{clock(duration)}</span>
        </div>
      )}
      <audio
        key={src}
        ref={audio}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration)
          setFailed(false)
        }}
        onError={() => setFailed(true)}
      />
    </div>
  )
}

function clock(seconds: number) {
  if (!Number.isFinite(seconds)) return '0:00'
  const s = Math.floor(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rest = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${rest}` : `${m}:${rest}`
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
