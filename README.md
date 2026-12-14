<p align="center">
  <img src=".github/assets/icon.png" width="128" alt="Trike">
</p>

<h1 align="center">Trike</h1>

<p align="center">
  A native macOS viewer for code, Markdown, git changes and dev servers.<br>
  Made to sit beside the Rex terminal while agents write the code.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-14%2B-black?logo=apple" alt="macOS 14+">
  <img src="https://img.shields.io/badge/Swift-6-F05138?logo=swift&logoColor=white" alt="Swift 6">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License"></a>
</p>

---

## Features

- **Files**: a file tree with git colours, tabs, and code highlighted by Shiki
- **Markdown and HTML**: rendered as GitHub renders them (alerts, math, Mermaid, front matter), with a table of contents and the source a click away
- **Everything else**: images, audio with its own player, and PDF, Office files and video through Quick Look
- **Changes**: every changed file's diff against HEAD, side by side or inline
- **Browser**: the dev servers running in the folder, found with `lsof`
- **Find**: ⌘P for files, ⇧⌘P for commands, ⌘F in a file, ⌘⇧F across the folder
- **Live**: everything updates as files change on disk
- **Rex's look**: Rex's 42 themes and its terminal font, light and dark

Trike views code and hands editing to your code editor; Markdown it edits itself. Its tree makes,
renames, duplicates and trashes files and folders, as Finder does; drag a row onto a folder to move it,
or drop files from Finder to copy them in. A repo's branch label switches its branch, or
opens another of its worktrees.

## Shortcuts

| Key | Action |
| --- | --- |
| ⌘O | Open a file or folder |
| ⌃R | Open a recent folder or file |
| ⇧⌘E | Show the Rex terminal working in this folder (or start one there) |
| ⌘N / ⇧⌘N | New file, new folder in the tree |
| ⌘⌫ | Move the tree's file to the Trash |
| ⌘P | Go to file |
| ⇧⌘P | Commands: every menu command, with its shortcut |
| ⌘F / ⌘G | Find in file, next match |
| ⌘⇧F | Find in folder |
| ⌘E | Read or edit a Markdown file |
| ⇧⌘↩ | Focus: the file alone, full screen |
| ⌥⌘L | Switch light and dark |
| ⌘= / ⌘- / ⌘0 | Zoom in, out, actual size |
| ⌘1–9 | Switch between open items |
| ⌘← | Fold the tree |
| ⌃⌘S | Toggle the sidebar |
| ⌘, | Settings |

## Getting started

Trike isn't released yet. Build it from source with Xcode's command-line tools and Node:

```sh
git clone git@github.com:kimmojae/trike.git
cd trike
(cd web && npm install)
scripts/bundle.sh          # builds Trike and installs it in ~/Applications
bin/trike ~/some/project   # opens a folder, or the current one with no path
```

To open a Rex pane's folder with a key, add an action to `~/.config/rex/init.lua` that runs `open -b dev.kimmojae.trike <cwd>`.

## Development

Trike is a thin Swift shell (`Sources/Trike`) around one web view. The whole interface is React, Vite and TypeScript (`web/`).

- `scripts/dev.sh [path]`: runs Trike against the Vite dev server, so changes under `web/` show at once
- `scripts/bundle.sh [release]`: builds the web page and the app, and installs it in `~/Applications`
- `scripts/make-icon.sh`: makes the app icon from the logo in `App/Logo`
- Right-click › Inspect Element opens the Web Inspector

## License

[MIT](LICENSE). The file and folder icons are from [Symbols](https://github.com/miguelsolorio/vscode-symbols) by Miguel Solorio, also MIT.

---

<p align="center"><sub>Trike is short for Triceratops: Rex's companion, with one horn for each mode.</sub></p>
