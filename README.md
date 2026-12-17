<p align="center">
  <img src=".github/assets/icon.png" width="128" alt="Trike">
</p>

<h1 align="center">Trike</h1>

<p align="center">
  A native macOS viewer for code, Markdown, git changes and dev servers.<br>
  Made to sit beside the <a href="https://www.superlogical.com/rex">Rex</a> terminal while agents write the code.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-14%2B-black?logo=apple" alt="macOS 14+">
  <img src="https://img.shields.io/badge/Swift-6-F05138?logo=swift&logoColor=white" alt="Swift 6">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React">
  <a href="https://www.superlogical.com/rex"><img src="https://img.shields.io/badge/works%20with-Rex-7FD8C4" alt="Works with Rex"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License"></a>
</p>

---

## Features

- **Files**: a file tree with git colours, tabs, and code highlighted by Shiki
- **Markdown and HTML**: rendered as GitHub renders them (alerts, math, Mermaid, front matter), with a table of contents and the source a click away
- **Everything else**: images, audio with its own player, and PDF, Office files and video through Quick Look
- **Changes**: every changed file's diff against HEAD, side by side or inline
- **Browser**: the dev servers running in the folder, found with `lsof`
- **Find**: ⌘P for files, ⇧⌘P for commands, ⌘F in a file, ⇧⌘F across the folder
- **Live**: everything updates as files change on disk
- **Rex's look**: [Rex](https://www.superlogical.com/rex)'s 42 themes and its terminal font, light and dark

Trike views code and hands editing to your code editor; Markdown it edits itself, and env files and .txt open ready to edit. Its tree makes,
renames, duplicates and trashes files and folders, as Finder does; drag a row onto a folder to move it,
or drop files from Finder to copy them in. A repo's branch label switches its branch, or
opens another of its worktrees.

## Integrations

Trike is a viewer on its own. The apps it works with are off until you turn them on in
**Settings › Integrations**.

| | Works with | What it adds |
| --- | --- | --- |
| <img src="https://www.superlogical.com/favicon.ico" width="16" alt=""> | [Rex](https://www.superlogical.com/rex), the terminal | **Show in Rex** (⇧⌘E) goes to the Rex terminal working in the folder, or starts a session there. Rex's ⇧⌘E can open a pane's folder here (below). |
| <img src="https://doop.design/favicon.png" width="16" alt=""> | [Doop](https://doop.design), the design canvas | The **Design** button shows the repo's Doop canvas, named by a `Doop canvas:` line in its AGENTS.md or CLAUDE.md. Doop on the web or a local server, not the desktop app. |

Rex's themes are read from Rex.app whether or not the Rex integration is on.

### Rex

Show in Rex asks Rex through its `rex` command, so Rex needs **Remote Control** on (Rex's
Settings › General) for Trike to switch to the session.

The other way round, from a Rex pane to Trike: add this action to `~/.config/rex/init.lua`.

```lua
rex.action({
  name = "open_in_trike",
  title = "Open in Trike",
  run = function(ctx)
    local p, err = rex.block.call("com.superlogical.terminal", "process", {})
    if not p then return nil, err end
    local cwd = p.foreground and p.foreground.cwd
    for _, a in ipairs(p.ancestors or {}) do cwd = cwd or a.cwd end
    if not cwd then return nil, "no working directory" end
    local h, start_err = rex.exec.start({ "/usr/bin/open", "-b", "dev.kimmojae.trike", cwd }, { detach = true })
    if not h then return nil, start_err end
    return cwd
  end,
})
rex.bind("cmd+shift+e", "open_in_trike")
```

## Shortcuts

| Key | Action |
| --- | --- |
| ⌘O | Open a file or folder |
| ⌃R | Open a recent folder or file |
| ⇧⌘E | Show in Rex (with the Rex integration on) |
| ⌘N / ⇧⌘N | New file, new folder in the tree |
| ⌘⌫ | Move the tree's file to the Trash |
| ⌘P | Go to file |
| ⇧⌘P | Commands: every menu command, with its shortcut |
| ⌘F / ⌘G | Find in file, next match |
| ⇧⌘F | Find in folder |
| ⌘E | Read or edit a Markdown file |
| ⇧⌘↩ | Focus: the file alone, full screen |
| ⌥Z | Word wrap: long lines of code and diffs go on below |
| ⌥⌘L | Switch light and dark |
| ⌘= / ⌘- / ⌘0 | Text larger, smaller; in the sidebar, the whole window. ⌘0 puts both back |
| ⌘1–9 | Switch between open items |
| ⌃1–9 | Switch spaces (Settings › Spaces) |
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
