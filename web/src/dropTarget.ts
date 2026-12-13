/** The tree's folder at a point of the page, where files dropped there go: a folder row's
    folder, a file row's folder, or the folder shown when below the rows. Null away from the tree. */
export function dropFolderAt(x: number, y: number): string | null {
  return document.elementFromPoint(x, y)?.closest('[data-drop-folder]')?.getAttribute('data-drop-folder') ?? null
}
