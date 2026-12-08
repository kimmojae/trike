import map from './symbols.json'

// File and folder icons from the Symbols icon theme (public/symbols), picked as rex-viewer
// and herdr-mods' code-explorer do: exact name, then the longest extension ("a.d.ts" tries
// "d.ts" before "ts"), then the language the extension stands for, then the default.

const names: Record<string, string> = map.names
const exts: Record<string, string> = map.exts
const langs: Record<string, string> = map.langs
const folders: Record<string, string> = map.folders

// Extensions VS Code knows by language id; Symbols maps many of these only through languageIds.
const languageIds: Record<string, string> = {
  ts: 'typescript', tsx: 'typescriptreact', js: 'javascript', jsx: 'javascriptreact', py: 'python',
  rb: 'ruby', go: 'go', rs: 'rust', c: 'c', cpp: 'cpp', cs: 'csharp', java: 'java', php: 'php',
  swift: 'swift', kt: 'kotlin', vue: 'vue', svelte: 'svelte', scss: 'scss', sass: 'sass', less: 'less',
  css: 'css', html: 'html', sql: 'sql', sh: 'shellscript', md: 'markdown', yaml: 'yaml', yml: 'yaml',
  json: 'json',
}

function resolve(name: string, dir: boolean): string {
  if (dir) return folders[name] ?? map.folder
  if (names[name]) return names[name]
  const parts = name.split('.')
  for (let i = 1; i < parts.length; i++) {
    const ext = parts.slice(i).join('.')
    const hit = exts[ext] ?? langs[languageIds[ext]]
    if (hit) return hit
  }
  return map.file
}

/** The icon's URL for a file or folder called `name`. */
export function iconFor(name: string, dir: boolean): string {
  return `symbols/${resolve(name.toLowerCase(), dir)}`
}
