import { bundledLanguagesInfo } from 'shiki/langs'

// Shiki's language for a file, from its name. Most ids and aliases are extensions already
// (ts, py, rs, yml); the rest are names or extensions that differ.
const byName: Record<string, string> = {
  dockerfile: 'docker',
  makefile: 'make',
  gnumakefile: 'make',
  'cmakelists.txt': 'cmake',
  gemfile: 'ruby',
  rakefile: 'ruby',
  podfile: 'ruby',
  'package.swift': 'swift',
  '.gitignore': 'shellscript',
  '.zshrc': 'shellscript',
  '.bashrc': 'shellscript',
  '.env': 'dotenv',
}

const byExtension: Record<string, string> = {
  mjs: 'javascript',
  cjs: 'javascript',
  mts: 'typescript',
  cts: 'typescript',
  h: 'c',
  hpp: 'cpp',
  cc: 'cpp',
  zsh: 'shellscript',
  sh: 'shellscript',
  jsonc: 'jsonc',
  plist: 'xml',
  svg: 'xml',
  entitlements: 'xml',
  mdx: 'mdx',
  lock: 'yaml',
}

const known = new Set<string>()
for (const info of bundledLanguagesInfo) {
  known.add(info.id)
  info.aliases?.forEach((alias) => known.add(alias))
}

/** The Shiki language for `path`, or null to show it as plain text. */
export function languageFor(path: string): string | null {
  const name = path.split('/').pop()!.toLowerCase()
  if (byName[name]) return byName[name]
  const ext = name.includes('.') ? name.split('.').pop()! : ''
  if (byExtension[ext]) return byExtension[ext]
  return known.has(ext) ? ext : null
}

/** The Shiki language for a Markdown code fence (```ts, ```Dockerfile), or null. */
export function languageForFence(info: string): string | null {
  const id = info.trim().split(/\s/)[0].toLowerCase()
  return byExtension[id] ?? byName[id] ?? (known.has(id) ? id : null)
}
