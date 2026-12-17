// Paths as the shell sends them: absolute, '/' between parts, no '/' at the end.

export const nameOf = (path: string) => path.split('/').filter(Boolean).pop() ?? path

/** The folder `path` is in; '' for a relative path with no folder. */
export const parentOf = (path: string) => {
  const at = path.lastIndexOf('/')
  return at < 0 ? '' : path.slice(0, at)
}

/** `path` is `folder` or lies somewhere inside it. */
export const inside = (path: string, folder: string) => path === folder || path.startsWith(folder + '/')

/** `path` with the home folder as ~. */
export const tilde = (path: string, home: string) => (path.startsWith(home + '/') ? '~' + path.slice(home.length) : path)
