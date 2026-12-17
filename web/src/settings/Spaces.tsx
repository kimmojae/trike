import { useState } from 'react'
import { FolderOpen, Plus, Search, Trash2 } from 'lucide-react'
import { call, type Settings as State } from '../bridge'
import { tilde } from '../paths'
import { Popover } from '../Popover'
import { SFSymbol } from '../SFSymbol'
import { Group, NameField } from './controls'
import styles from './Settings.module.css'

/** Spaces, as Arc's but by folder: Default, then each space with its symbol, name and folder.
    Any can go while another stays. */
export function Spaces({ state }: { state: State }) {
  const removable = state.spaces.length + (state.defaultSpace ? 1 : 0) > 1
  return (
    <>
      <p className={styles.intro}>
        Spaces split the sidebar's open folders by where they are, as Arc splits its tabs. Go between them with the dots at
        the sidebar's foot, its icon's menu, or a two-finger swipe across it.
      </p>
      <Group title="Your Spaces">
        {state.defaultSpace && (
          <div className={styles.space}>
            <SymbolTile icon={state.defaultSpace.icon} onPick={(icon) => call('setSpaceIcon', { icon })} />
            <div className={styles.spaceText}>
              <NameField value={state.defaultSpace.name} onSave={(name) => call('renameSpace', { name })} />
              <div className={styles.rowDetail}>Open folders in no other space</div>
            </div>
            {removable && (
              <button className={styles.iconButton} title="Remove Space" onClick={() => call('removeSpace')}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
        )}
        {state.spaces.map((space, index) => (
          <div key={index} className={styles.space}>
            <SymbolTile icon={space.icon} onPick={(icon) => call('setSpaceIcon', { index, icon })} />
            <div className={styles.spaceText}>
              <NameField value={space.name} onSave={(name) => call('renameSpace', { index, name })} />
              <div className={styles.rowDetail}>{tilde(space.folder, state.home)}</div>
            </div>
            <button className={styles.iconButton} title="Change Folder…" onClick={() => call('chooseSpaceFolder', index)}>
              <FolderOpen size={14} />
            </button>
            {removable && (
              <button className={styles.iconButton} title="Remove Space" onClick={() => call('removeSpace', index)}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
        <button className={styles.addSpace} onClick={() => call('addSpace')}>
          <Plus size={14} />
          Add Space…
        </button>
        {!state.defaultSpace && (
          <button className={styles.addSpace} onClick={() => call('addDefaultSpace')}>
            <Plus size={14} />
            Add Default Space
          </button>
        )}
      </Group>
    </>
  )
}

// The symbols a space can take, by kind: work, devices, code, documents, making, play, places,
// nature, people and the rest, after Trike's own mark. macOS has no list of every SF Symbol, so any other's name can
// be typed in the picker's field.
const SPACE_ICONS = [
  'trike', 'house', 'building.2', 'building.columns', 'briefcase', 'case', 'bag', 'cart', 'creditcard',
  'banknote', 'chart.bar', 'chart.pie', 'laptopcomputer', 'desktopcomputer', 'display', 'iphone', 'ipad',
  'applewatch', 'keyboard', 'printer', 'server.rack', 'externaldrive', 'cpu', 'memorychip', 'terminal',
  'chevron.left.forwardslash.chevron.right', 'curlybraces', 'number', 'function', 'command', 'ladybug', 'ant', 'hammer',
  'wrench.and.screwdriver', 'screwdriver', 'gearshape', 'gearshape.2', 'puzzlepiece', 'shippingbox', 'cube', 'cube.transparent',
  'square.stack.3d.up', 'doc', 'doc.text', 'folder', 'archivebox', 'tray', 'tray.full', 'book',
  'books.vertical', 'bookmark', 'newspaper', 'note.text', 'pencil', 'paperclip', 'calendar', 'clock',
  'alarm', 'timer', 'flask', 'testtube.2', 'atom', 'graduationcap', 'studentdesk', 'lightbulb',
  'brain', 'brain.head.profile', 'paintpalette', 'paintbrush', 'pencil.and.ruler', 'scissors', 'camera', 'photo',
  'film', 'video', 'music.note', 'headphones', 'mic', 'guitars', 'pianokeys', 'theatermasks',
  'gamecontroller', 'dice', 'puzzlepiece.extension', 'trophy', 'medal', 'flag', 'flag.checkered', 'target',
  'globe', 'globe.asia.australia', 'map', 'mappin', 'airplane', 'car', 'bicycle', 'tram',
  'sailboat', 'ferry', 'leaf', 'tree', 'mountain.2', 'sun.max', 'moon', 'cloud',
  'cloud.rain', 'snowflake', 'flame', 'drop', 'bolt', 'tornado', 'sparkles', 'star',
  'heart', 'bell', 'tag', 'gift', 'crown', 'diamond', 'seal', 'shield',
  'lock', 'key', 'person', 'person.2', 'person.3', 'figure.walk', 'figure.run', 'dumbbell',
  'sportscourt', 'soccerball', 'basketball', 'tennis.racket', 'cup.and.saucer', 'fork.knife', 'carrot', 'birthday.cake',
  'wineglass', 'pawprint', 'hare', 'tortoise', 'bird', 'fish', 'lizard', 'heart.text.square',
  'cross.case', 'pills', 'stethoscope', 'house.lodge', 'tent', 'building', 'storefront', 'envelope',
  'paperplane', 'bubble.left', 'bubble.left.and.bubble.right', 'phone', 'video.bubble', 'infinity', 'circle.hexagongrid', 'hexagon',
  'triangle', 'square', 'circle',
]

/** A space's symbol in a tile: a click opens the symbols to pick, with a field that finds one by
    name, or takes any SF Symbol's name. */
function SymbolTile({ icon, onPick }: { icon: string; onPick: (icon: string) => void }) {
  const [open, setOpen] = useState<DOMRect | null>(null)
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const shown = q ? SPACE_ICONS.filter((name) => name.includes(q)) : SPACE_ICONS
  // A name typed that isn't listed: offered as it is, for any SF Symbol.
  const typed = /^[a-z0-9.]+$/.test(q) && !SPACE_ICONS.includes(q) ? q : null
  const pick = (name: string) => {
    onPick(name)
    setOpen(null)
    setQuery('')
  }
  return (
    <>
      <button className={styles.symbolTile} title="Choose Icon" onClick={(e) => setOpen(e.currentTarget.getBoundingClientRect())}>
        <SFSymbol name={icon} size={18} />
      </button>
      {open && (
        <Popover
          className={styles.picker}
          style={{ top: Math.min(open.bottom + 6, window.innerHeight - 340), left: open.left }}
          onClose={() => setOpen(null)}
        >
          <label className={styles.pickerSearch}>
            <Search size={12} />
            <input
              autoFocus
              value={query}
              placeholder="Find, or an SF Symbol's name"
              spellCheck={false}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (shown[0] ?? typed) && pick((shown[0] ?? typed)!)}
            />
          </label>
          <div className={styles.pickerGrid}>
            {typed && (
              <button className={styles.pick} title={typed} onClick={() => pick(typed)}>
                <SFSymbol name={typed} size={16} />
              </button>
            )}
            {shown.map((name) => (
              <button
                key={name}
                className={name === icon ? `${styles.pick} ${styles.on}` : styles.pick}
                title={name}
                onClick={() => pick(name)}
              >
                <SFSymbol name={name} size={16} />
              </button>
            ))}
            {!shown.length && !typed && <p className={styles.pickerNone}>No symbol matches.</p>}
          </div>
        </Popover>
      )}
    </>
  )
}
