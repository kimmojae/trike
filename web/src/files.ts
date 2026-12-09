/** A file's size as Finder writes it, roughly: 12 B, 3.4 KB, 5.6 MB. */
export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** trike://file/… (the file on disk) or trike://head/… (as HEAD has it), the path encoded as in
    a URL. `version` changes the address so a file changed on disk loads again. */
export function fileURL(path: string, host: 'file' | 'head' = 'file', version = 0) {
  return `trike://${host}${path.split('/').map(encodeURIComponent).join('/')}${version ? `?v=${version}` : ''}`
}
