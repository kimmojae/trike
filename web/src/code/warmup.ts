// A little of each language the highlighter loads first, coloured once when the worker starts:
// a grammar's first file pays for compiling its patterns (a 500-line TSX file took 270 ms
// cold, 40 ms after this), so that is paid before anything is opened.
export const warmups: [lang: string, code: string][] = [
  [
    'tsx',
    `import { useEffect, useMemo, useState, type ReactNode } from 'react'
import styles from './View.module.css'

type Props<T> = { items: T[]; render?: (item: T, i: number) => ReactNode; onPick: (item: T) => void }

/** A list that picks one. */
export function List<T extends { id: string; name?: string }>({ items, render, onPick }: Props<T>) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => items.filter((x) => !query || x.name?.includes(query)), [items, query])
  useEffect(() => {
    const timer = setTimeout(() => setQuery(''), 1_000)
    return () => clearTimeout(timer)
  }, [items])
  return (
    <ul className={styles.list} data-count={shown.length}>
      {shown.map((item, i) => (
        <li key={item.id} onClick={() => onPick(item)}>
          {render ? render(item, i) : <span title={\`#\${i + 1}\`}>{item.name ?? 'Untitled'}</span>}
        </li>
      ))}
      {!shown.length && <li className={styles.empty}>Nothing matches “{query}”.</li>}
    </ul>
  )
}

export default async function load(url: string): Promise<Record<string, number> | null> {
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } })
    return res.ok ? ((await res.json()) as Record<string, number>) : null
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error), /\\d+(\\.\\d+)?/g)
    return null
  }
}`,
  ],
  [
    'typescript',
    `import { readFile } from 'node:fs/promises'
export interface Entry { readonly path: string; size?: number; tags: string[] }
export enum Kind { File = 'file', Folder = 'folder' }
abstract class Store<K extends string, V> implements Iterable<[K, V]> {
  protected map = new Map<K, V>()
  abstract key(value: V): K
  *[Symbol.iterator]() { yield* this.map }
}
export const sizes = async (paths: string[]): Promise<number[]> =>
  Promise.all(paths.map(async (p) => (await readFile(p)).byteLength ?? 0))
let total: number | undefined = 0b1010 + 0x1f + 1e3; total ??= 0
export type Pick2<T, K extends keyof T> = { [P in K]: T[P] } & Partial<Record<string, unknown>>`,
  ],
  [
    'javascript',
    `const re = /^(?<name>[a-z]+)-(\\d{2,})$/iu
export function* walk(node, depth = 0) { if (!node) return; yield [node, depth]; for (const c of node.children ?? []) yield* walk(c, depth + 1) }
module.exports = { re, walk, now: () => new Date().toISOString() }`,
  ],
  [
    'swift',
    `import AppKit

/// A folder's entries, sorted.
@MainActor
final class Folder: NSObject, Sendable {
    private(set) var entries: [URL] = []
    static let shared = Folder()

    func read(_ url: URL) async throws -> [String] {
        let names = try FileManager.default.contentsOfDirectory(atPath: url.path)
        guard !names.isEmpty else { return [] }
        return names.filter { !$0.hasPrefix(".") }.sorted { $0.localizedStandardCompare($1) == .orderedAscending }
    }

    enum Kind: String { case file, folder }
    var count: Int { entries.count * 2 + 0x10 }
    override var description: String { "Folder(\\(entries.count))" }
}`,
  ],
  ['json', `{ "name": "trike", "version": "0.1.0", "private": true, "scripts": { "dev": "vite" }, "list": [1, 2.5, -3e2, true, null] }`],
  [
    'css',
    `@import url('base.css');
:root { --gap: 8px; }
.list > li:hover, .list li.on::before { color: rgb(var(--text) / 0.8); margin: calc(var(--gap) * 2) 0 !important; }
@media (prefers-color-scheme: dark) { html[data-theme='x'] .a { transition: opacity 0.2s ease-in-out; } }`,
  ],
  [
    'html',
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Page</title>
<style>body { margin: 0; font: 14px/1.5 system-ui; }</style></head>
<body><main id="app" class="page" data-x='1'><a href="/docs?x=1&amp;y=2">Docs</a><!-- note --></main>
<script type="module">document.querySelector('#app')?.addEventListener('click', (e) => console.log(e.target))</script></body></html>`,
  ],
  [
    'shellscript',
    `#!/bin/sh
set -eu
for f in "$@"; do
  if [ -f "$f" ] && grep -q 'TODO' "$f"; then echo "\${f##*/}: $(wc -l < "$f")"; fi
done
case "\${1:-}" in -h|--help) exit 0 ;; *) ;; esac`,
  ],
  [
    'markdown',
    `# Title

Some **bold**, _italic_, \`code\` and a [link](https://example.com).

- [ ] a task
1. a step

> a quote

\`\`\`ts
const x = 1
\`\`\`

| a | b |
| - | - |
| 1 | 2 |`,
  ],
]
