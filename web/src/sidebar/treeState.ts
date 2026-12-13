import type { TreeState } from './Sidebar'

export const emptyTree: TreeState = { expanded: new Set(), tabs: [], preview: null, file: null, recent: [] }

/** `tree` showing `path`: its tab if open, else the preview tab replaced, else a new tab. */
export function show(tree: TreeState, path: string, pin: boolean): TreeState {
  let { tabs, preview } = tree
  if (tabs.includes(path)) {
    if (pin && preview === path) preview = null
  } else if (preview && !pin) {
    tabs = tabs.map((tab) => (tab === preview ? path : tab))
    preview = path
  } else {
    const at = tree.file ? tabs.indexOf(tree.file) + 1 : tabs.length
    tabs = [...tabs.slice(0, at), path, ...tabs.slice(at)]
    if (!pin) preview = path
  }
  const recent = [path, ...tree.recent.filter((p) => p !== path)].slice(0, 20)
  return { ...tree, tabs, preview, file: path, recent }
}

/** `tree` without the tab of `path`; the tab beside it is shown if it was. */
export function close(tree: TreeState, path: string): TreeState {
  const i = tree.tabs.indexOf(path)
  const tabs = tree.tabs.filter((tab) => tab !== path)
  const file = tree.file === path ? (tabs[i] ?? tabs[i - 1] ?? null) : tree.file
  return { ...tree, tabs, file, preview: tree.preview === path ? null : tree.preview }
}

const inside = (path: string, folder: string) => path === folder || path.startsWith(folder + '/')

/** `tree` after `from` was renamed `to`: its tabs, open folders and recent files follow it. */
export function moved(tree: TreeState, from: string, to: string): TreeState {
  const move = (path: string) => (inside(path, from) ? to + path.slice(from.length) : path)
  return {
    expanded: new Set([...tree.expanded].map(move)),
    tabs: tree.tabs.map(move),
    preview: tree.preview && move(tree.preview),
    file: tree.file && move(tree.file),
    recent: tree.recent.map(move),
  }
}

/** `tree` after `path` went to the Trash: the tabs of what was in it close. */
export function removed(tree: TreeState, path: string): TreeState {
  let next = tree
  for (const tab of tree.tabs) if (inside(tab, path)) next = close(next, tab)
  return {
    ...next,
    expanded: new Set([...next.expanded].filter((p) => !inside(p, path))),
    recent: next.recent.filter((p) => !inside(p, path)),
  }
}

/** `tree` with the folders above `path`, inside `root`, opened. */
export function expandTo(tree: TreeState, root: string, path: string): TreeState {
  const expanded = new Set(tree.expanded)
  for (let i = path.lastIndexOf('/'); i > root.length; i = path.lastIndexOf('/', i - 1)) expanded.add(path.slice(0, i))
  return { ...tree, expanded }
}

/** `tree` with the folder `path` opened, or closed if it was open. */
export function toggle(tree: TreeState, path: string): TreeState {
  const expanded = new Set(tree.expanded)
  if (!expanded.delete(path)) expanded.add(path)
  return { ...tree, expanded }
}

// Each folder's tree is saved for the next launch, its open folders as a list.
type SavedTree = Omit<TreeState, 'expanded'> & { expanded: string[] }

export const savedTrees = {
  parse: (saved: string) =>
    Object.fromEntries(
      Object.entries(JSON.parse(saved) as Record<string, SavedTree>).map(([root, t]) => [root, { ...t, expanded: new Set(t.expanded) }]),
    ) as Record<string, TreeState>,
  serialize: (trees: Record<string, TreeState>) =>
    JSON.stringify(Object.fromEntries(Object.entries(trees).map(([root, t]) => [root, { ...t, expanded: [...t.expanded] }]))),
}
