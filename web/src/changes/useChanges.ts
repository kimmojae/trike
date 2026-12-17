import { useCall, type Change, type Changes, type Events } from '../bridge'

// Changes only in folders git ignores (node_modules, a build) leave what it shows as it was.
const seenByGit = (root: string | null) => ({ item, git }: Events['fsChanged']) => item === root && git !== false

const sameFile = (a: Change, b: Change) =>
  a.path === b.path && a.status === b.status && a.added === b.added && a.removed === b.removed

// Files change all the time without changing the diff (a build, a save of the same text): the
// answer before is kept then, so the diff isn't laid out and coloured again.
const sameChanges = (a: Changes, b: Changes) =>
  a.top === b.top && a.patch === b.patch && a.files.length === b.files.length && a.files.every((f, i) => sameFile(f, b.files[i]))

/** What changed in the repo at `root` against HEAD, with the patch, read again as files change. */
export function useChanges(root: string | null): Changes | null {
  return useCall<Changes>('gitChanges', root, seenByGit(root), sameChanges)
}

/** How many files changed in the repo at `root`, as `useChanges` would list them, for the header's
    badge: git is asked for the names alone, not the patch. */
export function useChangedCount(root: string | null): number | null {
  return useCall<number>('gitChangedCount', root, seenByGit(root))
}
