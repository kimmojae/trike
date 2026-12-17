import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { call, useBridgeEvent, type Item, type State } from '../bridge'
import { inside, tilde } from '../paths'
import { SFSymbol } from '../SFSymbol'
import { useStored } from '../useStored'
import { Sidebar, type TreeState } from './Sidebar'
import { SpaceMenu } from './SpaceMenu'
import { emptyTree } from './treeState'
import styles from './SpaceSwitcher.module.css'

type Space = { name: string; folder: string | null; icon: string }

/** Spaces, as Arc's: Default, then those set in Settings, each holding the open items inside
    its folder (the deepest that has one); the sidebar shows one at a time. The items in no
    space's folder are Default's, or the first space's once Default is removed. */
export function useSpaces(state: State, selected: Item | null) {
  const { items } = state
  const spaces: Space[] = [...(state.defaultSpace ? [{ ...state.defaultSpace, folder: null }] : []), ...state.spaces]
  const spaceOf = (path: string) => {
    let best = 0
    let depth = -1
    spaces.forEach((s, i) => {
      if (s.folder && inside(path, s.folder) && s.folder.length > depth) {
        best = i
        depth = s.folder.length
      }
    })
    return best
  }
  const [spaceName, setSpaceName] = useStored('space', '')
  const space = Math.max(0, spaces.findIndex((s) => s.name === spaceName))
  const shownItems = spaces.length > 1 ? items.filter((item) => spaceOf(item.path) === space) : items
  // The item each space showed last, to go back to.
  const last = useRef<Record<string, string>>({})
  if (selected) last.current[spaces[spaceOf(selected.path)].name] = selected.path
  // An item of another space picked (Rex's ⇧⌘E, ⌘O, or going to a space): that space, so it
  // shows. Before the frame is drawn, so the sidebar never shows one space with another's tree.
  useLayoutEffect(() => {
    if (state.selected) setSpaceName(spaces[spaceOf(state.selected)].name)
  }, [state.selected, state.spaces])
  const goToSpace = (index: number) => {
    const next = spaces[index]
    if (!next || index === space) return
    // The item it showed last, or its first, so the card shows one of them; the space changes
    // once that's picked, both at once. One with no items changes now.
    const pick = items.find((item) => item.path === last.current[next.name]) ?? items.find((item) => spaceOf(item.path) === index)
    if (pick) call('select', pick.path)
    else setSpaceName(next.name)
  }
  // ⌃1–9 (View › Spaces) go to the spaces in order, as Aside's, at once: a key wants no slide.
  useBridgeEvent('goToSpace', goToSpace)
  return { spaces, space, spaceOf, shownItems, last: last.current, goToSpace }
}

/** A two-finger swipe across the sidebar drags the spaces as Arc's: the one shown follows the
    fingers with the next beside it, and once they lift it goes on to that one if dragged far
    enough, else springs back. Only a clearly sideways swipe starts it, so scrolling the tree
    doesn't. `track` holds the spaces side by side; `peek` is the one beside, while it shows. */
export function useSpaceSwipe(spaces: Space[], space: number, goToSpace: (index: number) => void) {
  const track = useRef<HTMLDivElement>(null)
  const [peek, setPeek] = useState<number | null>(null)
  const swipe = useRef({ dx: 0, on: false, busy: false, touching: false })
  const settled = useRef(false)
  const move = (x: number, ms = 0) => {
    const el = track.current
    if (!el) return
    el.style.transition = ms ? `transform ${ms}ms ease-out` : 'none'
    el.style.transform = x ? `translateX(${x}px)` : ''
  }
  // Slides to space `index` beside the one shown (put there first), then shows it.
  const slideTo = (index: number) => {
    const el = track.current
    if (!el || !spaces[index] || index === space) return
    swipe.current.busy = true
    setPeek(index)
    requestAnimationFrame(() => {
      move(index > space ? -el.offsetWidth : el.offsetWidth, 220)
      window.setTimeout(() => {
        settled.current = true
        goToSpace(index)
      }, 220)
    })
  }
  const onSwipe = (event: React.WheelEvent) => {
    const el = track.current
    const s = swipe.current
    // Only while the fingers are on the trackpad, not the coasting after they lift.
    if (!el || spaces.length < 2 || s.busy || !s.touching) return
    if (!s.on && Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 2) return
    s.on = true
    const width = el.offsetWidth
    s.dx = Math.max(-width, Math.min(width, s.dx + event.deltaX))
    const next = space + Math.sign(s.dx)
    const there = next !== space && !!spaces[next]
    setPeek(there ? next : null)
    // Past the first or last space it gives only a little, as an edge does.
    move(-(there ? s.dx : s.dx * 0.25))
  }
  // The fingers lifted: on to the space beside if dragged past a third of the way, else back.
  const onLift = () => {
    const el = track.current
    const s = swipe.current
    s.touching = false
    if (!el || !s.on) return
    const dx = s.dx
    Object.assign(s, { on: false, dx: 0 })
    const next = space + Math.sign(dx)
    if (spaces[next] && Math.abs(dx) > el.offsetWidth / 3) return slideTo(next)
    move(0, 200)
    window.setTimeout(() => setPeek(null), 200)
  }
  useBridgeEvent('swipe', (phase) => {
    if (phase === 'began') swipe.current.touching = true
    else onLift()
  })
  // The space slid to now shows where the track was: put the track back without a jump.
  useLayoutEffect(() => {
    if (!settled.current) return
    settled.current = false
    move(0)
    setPeek(null)
    swipe.current.busy = false
  }, [space])
  return { track, peek, onSwipe, slideTo }
}

/** The spaces at the sidebar's foot, as Arc's: the one shown's symbol with its menu at the left,
    a dot for each in the middle. Its menu stays open while the foot is hidden. */
export function SpaceSwitcher({ shown, spaces, space, home, onPick }: {
  shown: boolean
  spaces: Space[]
  space: number
  home: string
  onPick: (index: number) => void
}) {
  const [menu, setMenu] = useState<DOMRect | null>(null)
  return (
    <>
      {shown && (
        <div className={styles.spaces}>
          <button
            className={styles.spaceIcon}
            title={spaces[space].name}
            onClick={(event) => setMenu(event.currentTarget.getBoundingClientRect())}
          >
            <SFSymbol name={spaces[space].icon} size={16} />
            <ChevronDown size={12} />
          </button>
          <div className={styles.dots}>
            {spaces.map((s, i) => (
              <button
                key={s.name}
                className={i === space ? styles.on : undefined}
                title={`${s.folder ? `${s.name}: ${tilde(s.folder, home)}` : s.name} (⌃${i + 1})`}
                onClick={() => onPick(i)}
              />
            ))}
          </div>
        </div>
      )}
      {menu && <SpaceMenu spaces={spaces} current={space} anchor={menu} onPick={onPick} onClose={() => setMenu(null)} />}
    </>
  )
}

/** Another space as it would show, while it slides in beside the one shown: its items, the one it
    showed last picked, and that folder's tree. Only to look at; nothing in it opens. A plain
    function, not a component, so it is the same Sidebar that shows once the space does. */
export function peekSidebar({ items, allItems, last, home, trees }: {
  items: Item[]
  allItems: Item[]
  last: string | null
  home: string
  trees: Record<string, TreeState>
}) {
  const selected = items.find((item) => item.path === last) ?? items[0] ?? null
  const tree = selected?.kind === 'folder' ? (trees[selected.path] ?? emptyTree) : null
  const none = () => {}
  return (
    <Sidebar
      items={items}
      allItems={allItems}
      selected={selected}
      home={home}
      tree={tree}
      panel={null}
      onToggle={none}
      onCollapse={none}
      onOpen={none}
      onPin={none}
      onCreated={none}
      onMoved={none}
      onRemoved={none}
    />
  )
}
