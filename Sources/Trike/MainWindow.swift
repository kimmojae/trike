import AppKit
import WebKit

/// The one window: a web view over the whole window, under a transparent title bar, so the
/// page draws the sidebar and the card and the traffic lights float over the sidebar.
@MainActor
final class MainWindow: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate, NSWindowDelegate {
    let window: NSWindow
    private let webView: TrikeWebView
    private let browsers: Browsers
    private let quickLook: QuickLook
    private let watcher = FolderWatcher()
    private let state: AppState
    private var theme: RexTheme?
    /// Events go out only after the page said hello; until then it reads the state itself.
    private var pageReady = false
    private var appearanceObservation: NSKeyValueObservation?
    private var search: Task<Search.Result, Never>?
    /// Web addresses that arrived before the page was ready for them.
    private var pendingWeb: [String] = []

    init(state: AppState) {
        self.state = state
        (window, webView) = TrikeWebView.window("Trike", size: NSSize(width: 1100, height: 720),
                                                minSize: NSSize(width: 640, height: 400))
        browsers = Browsers(host: webView)
        let savedZoom = UserDefaults.standard.double(forKey: "zoom")
        if savedZoom > 0 { webView.pageZoom = savedZoom }
        quickLook = QuickLook(host: webView)

        super.init()

        webView.configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "trike")
        webView.navigationDelegate = self
        window.delegate = self
        webView.onDropFiles = { [weak self] urls, point in
            self?.send("dropFiles", ["paths": urls.map(\.path), "x": point.x, "y": point.y])
            NSApp.activate()
        }
        webView.onDropOver = { [weak self] point in
            self?.send("dropOver", point.map { ["x": $0.x, "y": $0.y] })
        }
        browsers.onState = { [weak self] state in self?.send("browser", state) }
        state.onReveal = { [weak self] root, path, isFolder in
            self?.send("reveal", ["root": root, "path": path, "folder": isFolder])
        }
        state.onChange = { [weak self] in
            self?.send("state", self?.snapshot)
            self?.watchItems()
        }
        watcher.onChange = { [weak self] item, paths in
            guard let self else { return }
            let paths = item.contains("/.git/") ? paths : paths.filter(Self.matters)
            guard !paths.isEmpty else { return }
            // A branch switched in the terminal shows at once.
            if paths.contains(where: { $0.hasSuffix("/.git/HEAD") }) { state.refreshBranches() }
            if away { keep(item, paths) } else { send("fsChanged", ["item": item, "paths": paths, "git": seenByGit(paths)]) }
        }
        watchItems()
        appearanceObservation = NSApp.observe(\.effectiveAppearance) { [weak self] _, _ in
            MainActor.assumeIsolated { self?.refreshTheme() }
        }
        refreshTheme()
        load()
    }

    private var snapshot: [String: Any] { state.snapshot(theme: theme) }

    private func watchItems() {
        watcher.watch(state.items.map { item in
            (item.url.path, item.isFolder ? item.url.path : item.url.deletingLastPathComponent().path)
        })
    }

    /// Inside .git only what moves HEAD or the index is worth telling the page about (a commit,
    /// a checkout, staging); git writes its objects and logs there all the time, and the tree
    /// doesn't show the folder.
    private static func matters(_ path: String) -> Bool {
        guard let at = path.range(of: "/.git/") else { return true }
        let rest = path[at.upperBound...]
        return rest == "HEAD" || rest == "index" || rest == "packed-refs" || rest.hasPrefix("refs/")
    }

    /// The folders git ignores in each repo shown, as its last `gitStatus` found them.
    private var ignored: [String] = []

    /// Whether git could see a change to any of `paths`: not when all are in folders it ignores
    /// (node_modules, a build), which change all the time without changing what git shows.
    private func seenByGit(_ paths: [String]) -> Bool {
        paths.contains { path in !ignored.contains { path == $0 || path.hasPrefix($0 + "/") } }
    }

    /// Asks before ⌘⌫ trashes, as VS Code does, until told not to ask again.
    private func confirmTrash(_ path: String) async -> Bool {
        let key = "trashWithoutAsking"
        if UserDefaults.standard.bool(forKey: key) { return true }
        let url = URL(filePath: path)
        let folder = (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) ?? false
        let alert = NSAlert()
        alert.messageText = folder
            ? "Are you sure you want to delete “\(url.lastPathComponent)” and its contents?"
            : "Are you sure you want to delete “\(url.lastPathComponent)”?"
        alert.informativeText = "You can put it back with ⌘Z, or from the Trash."
        alert.addButton(withTitle: "Move to Trash")
        alert.addButton(withTitle: "Cancel")
        alert.showsSuppressionButton = true
        alert.suppressionButton?.title = "Do not ask me again"
        let answer = await alert.beginSheetModal(for: window)
        guard answer == .alertFirstButtonReturn else { return false }
        if alert.suppressionButton?.state == .on { UserDefaults.standard.set(true, forKey: key) }
        return true
    }

    // MARK: Away

    /// The window is closed (it is kept, to show again) or in the Dock: nothing shows the files,
    /// so their changes aren't sent while it is. What changed is kept by item and sent once it
    /// shows again, or, past a few thousand paths, only that the item changed throughout.
    private var away = false
    private var missed: [String: Set<String>] = [:]
    private var missedAll: Set<String> = []
    private static let maxMissed = 2000

    private func keep(_ item: String, _ paths: [String]) {
        guard !missedAll.contains(item) else { return }
        var set = missed[item] ?? []
        set.formUnion(paths)
        if set.count > Self.maxMissed {
            missed[item] = nil
            missedAll.insert(item)
        } else {
            missed[item] = set
        }
    }

    func windowWillClose(_ notification: Notification) { away = true }
    func windowDidMiniaturize(_ notification: Notification) { away = true }

    /// Shown again (opened, or out of the Dock): the page catches up on what it missed.
    func windowDidChangeOcclusionState(_ notification: Notification) {
        guard away, window.isVisible, !window.isMiniaturized, window.occlusionState.contains(.visible) else { return }
        away = false
        let open = Set(state.items.map(\.url.path))
        for (item, paths) in missed where open.contains(item) {
            send("fsChanged", ["item": item, "paths": Array(paths)])
        }
        for item in missedAll where open.contains(item) {
            send("fsChanged", ["item": item, "paths": [String](), "all": true])
        }
        missed = [:]
        missedAll = []
    }

    /// `TRIKE_DEV_URL` (the Vite dev server) while developing, the built page otherwise.
    static let pageURL = ProcessInfo.processInfo.environment["TRIKE_DEV_URL"].flatMap(URL.init(string:))
        ?? WebSchemeHandler.indexURL
    private var pageURL: URL { Self.pageURL }

    private func load() {
        webView.load(URLRequest(url: pageURL))
    }

    /// Reads Rex's theme for the current appearance again and passes it on when it changed.
    func refreshTheme() {
        let next = RexThemes.current(dark: Appearance.isDark)
        window.backgroundColor = next?.sidebar ?? .windowBackgroundColor
        guard next != theme else { return }
        theme = next
        send("theme", next?.json)
    }

    /// A web address to show in the page's browser or Design mode.
    func openWeb(_ url: URL) {
        if pageReady { send("openWeb", url.absoluteString) } else { pendingWeb.append(url.absoluteString) }
    }

    /// Sends the state again, as after the editor was changed in Settings.
    func refreshState() {
        send("state", snapshot)
    }

    /// ⌘+, ⌘- and ⌘0: the whole page larger or smaller, as VS Code zooms, kept for the next launch.
    /// The page keeps the title bar row (the traffic lights' row) at its own size.
    private static let zoomLevels: [Double] = [0.75, 0.85, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.75, 2]

    func zoom(_ step: Int) {
        let current = webView.pageZoom
        let levels = Self.zoomLevels
        let index = levels.firstIndex { abs($0 - current) < 0.01 } ?? levels.firstIndex(of: 1)!
        let next = step == 0 ? 1 : levels[min(max(index + step, 0), levels.count - 1)]
        setZoom(next)
    }

    private func setZoom(_ zoom: Double) {
        webView.pageZoom = zoom
        // Zoom in focus mode lasts only while it's on, so it isn't kept.
        if focusZoom == nil { UserDefaults.standard.set(zoom, forKey: "zoom") }
        send("zoom", zoom)
    }

    /// The zoom before focus mode came on, to go back to as it goes off.
    private var focusZoom: Double?

    // MARK: Full screen

    /// In full screen the title bar and its toolbar hide with the menu bar, coming down only
    /// when the pointer goes to the top, so they don't cover the top of the page.
    func window(_ window: NSWindow, willUseFullScreenPresentationOptions proposedOptions: NSApplication.PresentationOptions = []) -> NSApplication.PresentationOptions {
        proposedOptions.union([.fullScreen, .autoHideMenuBar, .autoHideToolbar])
    }

    /// The page leaves no room for the traffic lights, which full screen hides.
    func windowWillEnterFullScreen(_ notification: Notification) { send("fullScreen", true) }
    func windowWillExitFullScreen(_ notification: Notification) { send("fullScreen", false) }

    /// The page owns the sidebar; the menu item only asks it to fold or unfold.
    func toggleSidebar() {
        send("toggleSidebar", nil)
    }

    func send(_ type: String, _ payload: Any?) {
        guard pageReady else { return }
        webView.emit(type, payload)
    }

    static func isExternal(_ url: URL) -> Bool {
        ["http", "https", "mailto"].contains(url.scheme?.lowercased() ?? "")
    }

    // MARK: Navigation

    /// The page stays the app: anything that would load another page in the window goes to
    /// the browser instead, or nowhere.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if url.scheme == pageURL.scheme, url.host() == pageURL.host(), url.port == pageURL.port { return .allow }
        if Self.isExternal(url) { NSWorkspace.shared.open(url) }
        return .cancel
    }

    // MARK: Calls from the page (`call(name, args)` in web/src/bridge.ts)

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        await webView.answer(message, handle)
    }

    private func handle(_ name: String, _ args: Any?) async throws -> Any? {
        switch name {
        case "hello":
            pageReady = true
            var state = snapshot
            state["zoom"] = webView.pageZoom
            state["fullScreen"] = window.styleMask.contains(.fullScreen)
            state["openWeb"] = pendingWeb
            pendingWeb = []
            return state
        case "readFile":
            let path: String = try arg(args, "readFile needs a path")
            return await Task.detached { FileReader.read(path) }.value.json
        case "select":
            if let path = args as? String { state.select(path) }
        case "listFolder":
            let path: String = try arg(args, "listFolder needs a path")
            return await Task.detached { FolderReader.list(path) }.value.map(\.json)
        case "gitStatus":
            let path: String = try arg(args, "gitStatus needs a path")
            let status = await Task.detached { Git.status(at: URL(filePath: path)) }.value
            ignored = status.compactMap { $0.value == "ignored" ? $0.key : nil }
            return status
        case "listFiles":
            let path: String = try arg(args, "listFiles needs a path")
            return await Task.detached { FileIndex.files(in: path) }.value
        case "devPorts":
            let path: String = try arg(args, "devPorts needs a path")
            return await Task.detached { DevServers.ports(in: path) }.value.map(\.json)
        case "browserShow":
            guard let a = args as? [String: Any], let key = a["key"] as? String,
                  let rect = CGRect(page: a["rect"]) else { throw Problem("browserShow needs a key and a rect") }
            // A web address, or a file on disk with the folder it may read from.
            let url = (a["file"] as? String).map { URL(filePath: $0) } ?? (a["url"] as? String).flatMap(URL.init(string:))
            let readAccess = (a["readAccess"] as? String).map { URL(filePath: $0, directoryHint: .isDirectory) }
            browsers.show(key: key, rect: rect, url: url, readAccess: readAccess, style: a["style"] as? String)
        case "quickLookShow":
            guard let a = args as? [String: Any], let path = a["path"] as? String,
                  let rect = CGRect(page: a["rect"]) else { throw Problem("quickLookShow needs a path and a rect") }
            quickLook.show(path: path, rect: rect)
        case "quickLookReload":
            quickLook.reload()
        case "quickLookHide":
            quickLook.hide()
        case "browserHide":
            browsers.hide()
        case "browserClose":
            browsers.close(key: try arg(args, "browserClose needs a key"))
        case "browserGo":
            guard let a = args as? [String: Any], let key = a["key"] as? String, let action = a["action"] as? String
            else { throw Problem("browserGo needs a key and an action") }
            browsers.go(key: key, action: action, url: a["url"] as? String)
        case "searchFolder":
            guard let a = args as? [String: Any], let folder = a["folder"] as? String, let text = a["text"] as? String
            else { throw Problem("searchFolder needs a folder and the text") }
            let query = Search.Query(text: text, caseSensitive: a["caseSensitive"] as? Bool ?? false,
                                     wholeWord: a["wholeWord"] as? Bool ?? false, regex: a["regex"] as? Bool ?? false)
            // A newer query stops the one before it.
            search?.cancel()
            let task = Task.detached { Search.run(in: folder, query) }
            search = task
            let result = await task.value
            return task.isCancelled ? nil : result.json
        case "browserRun":
            guard let a = args as? [String: Any], let key = a["key"] as? String, let script = a["script"] as? String
            else { throw Problem("browserRun needs a key and a script") }
            return await browsers.run(key: key, script: script, args: a["args"] as? [String: Any] ?? [:])
        case "findInPage":
            guard let a = args as? [String: Any], let key = a["key"] as? String, let text = a["text"] as? String
            else { throw Problem("findInPage needs a key and the text") }
            return await browsers.find(key: key, text: text, caseSensitive: a["caseSensitive"] as? Bool ?? false,
                                       backwards: a["backwards"] as? Bool ?? false)
        case "gitChanges":
            let path: String = try arg(args, "gitChanges needs a path")
            return await Task.detached { Git.changes(at: URL(filePath: path)) }.value?.json
        case "gitChangedCount":
            let path: String = try arg(args, "gitChangedCount needs a path")
            return await Task.detached { Git.changedCount(at: URL(filePath: path)) }.value
        case "gitHeadContents":
            let path: String = try arg(args, "gitHeadContents needs a path")
            return await Task.detached { Git.headContents(of: path) }.value
        case "appearance":
            // "toggle" from focus mode's button.
            guard args as? String == "toggle" else { throw Problem("appearance takes toggle") }
            Appearance.toggle()
        case "zoom":
            // The whole page, as ⌘+ and ⌘- were used outside the text.
            zoom(try arg(args, "zoom needs a step"))
        case "focus":
            // Focus mode coming on or going off: light or dark and zoom changed in it go back.
            if args as? Bool == true {
                Appearance.save()
                focusZoom = webView.pageZoom
            } else {
                Appearance.restore()
                if let before = focusZoom {
                    focusZoom = nil
                    setZoom(before)
                }
            }
        case "setFullScreen":
            // Focus mode going full screen, or back; true when the window changed.
            let wanted: Bool = try arg(args, "setFullScreen needs true or false")
            guard window.styleMask.contains(.fullScreen) != wanted else { return false }
            window.toggleFullScreen(nil)
            return true
        case "closeItem":
            // An open item closed from its × in the sidebar or its tab, or with ⌘W.
            state.close(try arg(args, "closeItem needs a path"))
        case "moveItem":
            // An open item dragged to another place in the sidebar's list.
            guard let a = args as? [String: Any], let path = a["path"] as? String, let index = a["index"] as? Int
            else { throw Problem("moveItem needs a path and an index") }
            state.move(path, to: index)
        case "closeWindow":
            window.performClose(nil)
        case "showSettings":
            // A page of it, such as "spaces", or none.
            (NSApp.delegate as? AppDelegate)?.showSettings(page: args as? String)
        case "openPanel":
            let only = args as? String
            (NSApp.delegate as? AppDelegate)?.openPanel(files: only != "folder", folders: only != "file")
        case "openInEditor":
            Editors.open(try arg(args, "openInEditor needs a path"))
        case "writeFile":
            // The Markdown editor saving: { saved: true }, or { changed: what the file holds now }.
            guard let a = args as? [String: Any], let path = a["path"] as? String, let text = a["text"] as? String
            else { throw Problem("writeFile needs a path and a text") }
            switch FileWriter.write(path: path, text: text, expected: a["expected"] as? String) {
            case .saved: return ["saved": true]
            case .changed(let current): return ["changed": current]
            case .failed(let problem): throw Problem(problem)
            }
        case "branches":
            let path: String = try arg(args, "branches needs a path")
            return await Task.detached { Git.branches(at: URL(filePath: path)) }.value?.json
        case "github":
            // The header's GitHub button: the branch's page when it has been pushed, else the repo's.
            let path: String = try arg(args, "github needs a path")
            let page = await Task.detached { GitHub.page(at: URL(filePath: path))?.absoluteString }.value
            return page
        case "switchBranch":
            // A branch picked in an item's branch menu: checked out in its folder.
            guard let a = args as? [String: Any], let path = a["path"] as? String, let branch = a["branch"] as? String
            else { throw Problem("switchBranch needs a path and a branch") }
            if let problem = await Task.detached(operation: { Git.switchBranch(at: URL(filePath: path), to: branch) }).value {
                throw Problem(problem)
            }
            state.refreshBranches()
            return true
        case "openWorktree":
            // Another worktree picked in the menu: its folder takes the item's place.
            guard let a = args as? [String: Any], let from = a["from"] as? String, let to = a["to"] as? String
            else { throw Problem("openWorktree needs from and to") }
            state.replace(from, with: URL(filePath: to))
        case "createEntry":
            // A file or folder named in the tree.
            guard let a = args as? [String: Any], let folder = a["folder"] as? String, let name = a["name"] as? String
            else { throw Problem("createEntry needs a folder and a name") }
            return try FileOps.create(in: folder, name: name, directory: a["directory"] as? Bool ?? false)
        case "renameEntry":
            guard let a = args as? [String: Any], let path = a["path"] as? String, let name = a["name"] as? String
            else { throw Problem("renameEntry needs a path and a name") }
            return try FileOps.rename(path, to: name)
        case "moveEntries", "copyEntries":
            // Rows dragged in the tree (moved), or files from Finder dropped on it (copied).
            guard let a = args as? [String: Any], let paths = a["paths"] as? [String], let folder = a["folder"] as? String
            else { throw Problem("\(name) needs paths and a folder") }
            return try FileOps.transfer(paths, into: folder, copy: name == "copyEntries")
        case "removeRecent":
            // A recent item's × in ⌃R's list.
            Recents.remove(try arg(args, "removeRecent needs a path"))
            send("state", snapshot)
        case "openPaths":
            // Files dropped on the window away from the tree: they open as items.
            for path in args as? [String] ?? [] { state.open(URL(filePath: path)) }
        case "duplicateEntry":
            return try FileOps.duplicate(try arg(args, "duplicateEntry needs a path"))
        case "trashEntry":
            let path: String = try arg(args, "trashEntry needs a path")
            guard await confirmTrash(path) else { return nil }
            return try FileOps.trash(path)
        case "untrash":
            return try FileOps.untrash()
        case "setTask":
            // A checkbox clicked in a Markdown preview.
            guard let a = args as? [String: Any], let path = a["path"] as? String, let line = a["line"] as? Int,
                  let checked = a["checked"] as? Bool else { throw Problem("setTask needs a path, a line and checked") }
            if let problem = TaskList.set(path: path, line: line, checked: checked) { throw Problem(problem) }
            return true
        case "commands":
            return Commands.list()
        case "runCommand":
            Commands.run(try arg(args, "runCommand needs an id"))
        case "openDoopBox":
            DoopBox.open()
        case "revealInFinder":
            let path: String = try arg(args, "revealInFinder needs a path")
            NSWorkspace.shared.activateFileViewerSelecting([URL(filePath: path)])
        case "contextMenu":
            guard let a = args as? [String: Any], let path = a["path"] as? String,
                  let kind = (a["kind"] as? String).flatMap(ContextMenu.Kind.init(rawValue:))
            else { throw Problem("contextMenu needs a path and a kind") }
            ContextMenu.show(for: path, kind: kind, in: webView,
                             onClose: { [weak self] in self?.state.close(path) },
                             onEdit: { [weak self] action in self?.send("treeEdit", ["action": action, "path": path]) })
            // Opening with another editor makes it the default, which the header shows.
            send("state", snapshot)
        case "openFile":
            // A link in a document to another file beside it.
            guard let path = args as? String, FileManager.default.fileExists(atPath: path) else {
                throw Problem("no such file")
            }
            state.open(URL(filePath: path))
        case "openURL":
            guard let string = args as? String, let url = URL(string: string), Self.isExternal(url) else {
                throw Problem("not a web link")
            }
            NSWorkspace.shared.open(url)
        default:
            throw Problem("unknown call: \(name)")
        }
        return nil
    }
}
