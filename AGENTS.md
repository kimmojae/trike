# Trike — notes for agents

A native macOS (Swift) viewer that sits beside the Rex terminal: file tree, code, Markdown, git
changes and a browser for dev servers. It opens any file or folder, not only Rex repos.

Read `docs/PLAN.md` first: what was decided, where the design is, how Rex fits in, and the build
order. The design lives in the Doop canvas `trike` (MCP `doop`); follow its screens and components.

Doop canvas: http://localhost:4300/c/aVycC0JSby

## Rules

- Answer the user in Korean. UI text (menus, labels, messages) is English.
- Never `git commit` unless asked; the user pushes.
- Node comes from mise: install packages only through `web/package.json`, never globally.
- Colours come from the Rex theme the user picked (`themes.json` in Rex.app), never hard-coded.
- Pass file paths to processes as separate arguments, never inside a shell string.
- Before calling a UI change done, build it, run it, and look at the window.
