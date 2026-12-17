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

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(WebSchemeHandler(), forURLScheme: WebSchemeHandler.scheme)
        webView = TrikeWebView(frame: .zero, configuration: config)
        webView.isInspectable = true
        // Let the window colour show until the page paints, instead of a white flash.
        webView.setValue(false, forKey: "drawsBackground")
        browsers = Browsers(host: webView)
        let savedZoom = UserDefaults.standard.double(forKey: "zoom")
        if savedZoom > 0 { webView.pageZoom = savedZoom }
        quickLook = QuickLook(host: webView)

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 720),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        // An empty toolbar makes the title bar as tall as Rex's, with the traffic lights in
        // the same place. Clicks there still go to the page.
        window.toolbar = NSToolbar(identifier: "Trike")
        window.toolbarStyle = .unified
        window.titlebarSeparatorStyle = .none
        window.title = "Trike"
        window.minSize = NSSize(width: 640, height: 400)
        window.isReleasedWhenClosed = false
        window.contentView = webView
        window.setFrameAutosaveName("Trike")
        if !window.setFrameUsingName("Trike") { window.center() }

        super.init()

        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "trike")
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
            self?.send("fsChanged", ["item": item, "paths": paths])
            // A branch switched in the terminal shows at once.
            if paths.contains(where: { $0.hasSuffix("/.git/HEAD") }) { self?.state.refreshBranches() }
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

    /// `TRIKE_DEV_URL` (the Vite dev server) while developing, the built page otherwise.
    static let pageURL = ProcessInfo.processInfo.environment["TRIKE_DEV_URL"].flatMap(URL.init(string:))
        ?? WebSchemeHandler.indexURL
    private var pageURL: URL { Self.pageURL }

    private func load() {
        webView.load(URLRequest(url: pageURL))
    }

    /// Reads Rex's theme for the current appearance again and passes it on when it changed.
    func refreshTheme() {
        let dark = NSApp.effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        let next = RexThemes.current(dark: dark)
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
        webView.callAsyncJavaScript("window.trike.emit(type, payload)",
                                    arguments: ["type": type, "payload": payload ?? NSNull()],
                                    in: nil, in: .page)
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
        guard let body = message.body as? [String: Any], let name = body["name"] as? String else {
            return (nil, "bad message")
        }
        let args = body["args"]
        switch name {
        case "hello":
            pageReady = true
            var state = snapshot
            state["zoom"] = webView.pageZoom
            state["fullScreen"] = window.styleMask.contains(.fullScreen)
            state["openWeb"] = pendingWeb
            pendingWeb = []
            return (state, nil)
        case "ping":
            return ("pong", nil)
        case "readFile":
            guard let path = args as? String else { return (nil, "readFile needs a path") }
            let content = await Task.detached { FileReader.read(path) }.value
            return (content.json, nil)
        case "select":
            if let path = args as? String { state.select(path) }
            return (nil, nil)
        case "listFolder":
            guard let path = args as? String else { return (nil, "listFolder needs a path") }
            return (await Task.detached { FolderReader.list(path) }.value.map(\.json), nil)
        case "gitStatus":
            guard let path = args as? String else { return (nil, "gitStatus needs a path") }
            return (await Task.detached { Git.status(at: URL(filePath: path)) }.value, nil)
        case "listFiles":
            guard let path = args as? String else { return (nil, "listFiles needs a path") }
            return (await Task.detached { FileIndex.files(in: path) }.value, nil)
        case "devPorts":
            guard let path = args as? String else { return (nil, "devPorts needs a path") }
            return (await Task.detached { DevServers.ports(in: path) }.value.map(\.json), nil)
        case "browserShow":
            guard let a = args as? [String: Any], let key = a["key"] as? String,
                  let rect = CGRect(page: a["rect"]) else { return (nil, "browserShow needs a key and a rect") }
            // A web address, or a file on disk with the folder it may read from.
            let url = (a["file"] as? String).map { URL(filePath: $0) } ?? (a["url"] as? String).flatMap(URL.init(string:))
            let readAccess = (a["readAccess"] as? String).map { URL(filePath: $0, directoryHint: .isDirectory) }
            browsers.show(key: key, rect: rect, url: url, readAccess: readAccess, style: a["style"] as? String)
            return (nil, nil)
        case "quickLookShow":
            guard let a = args as? [String: Any], let path = a["path"] as? String,
                  let rect = CGRect(page: a["rect"]) else { return (nil, "quickLookShow needs a path and a rect") }
            quickLook.show(path: path, rect: rect)
            return (nil, nil)
        case "quickLookReload":
            quickLook.reload()
            return (nil, nil)
        case "quickLookHide":
            quickLook.hide()
            return (nil, nil)
        case "browserHide":
            browsers.hide()
            return (nil, nil)
        case "browserClose":
            guard let key = args as? String else { return (nil, "browserClose needs a key") }
            browsers.close(key: key)
            return (nil, nil)
        case "browserGo":
            guard let a = args as? [String: Any], let key = a["key"] as? String, let action = a["action"] as? String
            else { return (nil, "browserGo needs a key and an action") }
            browsers.go(key: key, action: action, url: a["url"] as? String)
            return (nil, nil)
        case "searchFolder":
            guard let a = args as? [String: Any], let folder = a["folder"] as? String, let text = a["text"] as? String
            else { return (nil, "searchFolder needs a folder and the text") }
            let query = Search.Query(text: text, caseSensitive: a["caseSensitive"] as? Bool ?? false,
                                     wholeWord: a["wholeWord"] as? Bool ?? false, regex: a["regex"] as? Bool ?? false)
            // A newer query stops the one before it.
            search?.cancel()
            let task = Task.detached { Search.run(in: folder, query) }
            search = task
            let result = await task.value
            return (task.isCancelled ? nil : result.json, nil)
        case "browserRun":
            guard let a = args as? [String: Any], let key = a["key"] as? String, let script = a["script"] as? String
            else { return (nil, "browserRun needs a key and a script") }
            return (await browsers.run(key: key, script: script, args: a["args"] as? [String: Any] ?? [:]), nil)
        case "findInPage":
            guard let a = args as? [String: Any], let key = a["key"] as? String, let text = a["text"] as? String
            else { return (nil, "findInPage needs a key and the text") }
            let found = await browsers.find(key: key, text: text, caseSensitive: a["caseSensitive"] as? Bool ?? false,
                                            backwards: a["backwards"] as? Bool ?? false)
            return (found, nil)
        case "gitChanges":
            guard let path = args as? String else { return (nil, "gitChanges needs a path") }
            return (await Task.detached { Git.changes(at: URL(filePath: path)) }.value?.json, nil)
        case "gitHeadContents":
            guard let path = args as? String else { return (nil, "gitHeadContents needs a path") }
            return (await Task.detached { Git.headContents(of: path) }.value, nil)
        case "appearance":
            // "toggle" from focus mode's button.
            guard args as? String == "toggle" else { return (nil, "appearance takes toggle") }
            Appearance.toggle()
            return (nil, nil)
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
            return (nil, nil)
        case "setFullScreen":
            // Focus mode going full screen, or back; true when the window changed.
            guard let wanted = args as? Bool else { return (nil, "setFullScreen needs true or false") }
            guard window.styleMask.contains(.fullScreen) != wanted else { return (false, nil) }
            window.toggleFullScreen(nil)
            return (true, nil)
        case "closeItem":
            // An open item closed from its × in the sidebar or its tab, or with ⌘W.
            guard let path = args as? String else { return (nil, "closeItem needs a path") }
            state.close(path)
            return (nil, nil)
        case "moveItem":
            // An open item dragged to another place in the sidebar's list.
            guard let a = args as? [String: Any], let path = a["path"] as? String, let index = a["index"] as? Int
            else { return (nil, "moveItem needs a path and an index") }
            state.move(path, to: index)
            return (nil, nil)
        case "closeWindow":
            window.performClose(nil)
            return (nil, nil)
        case "showSettings":
            // A page of it, such as "spaces", or none.
            (NSApp.delegate as? AppDelegate)?.showSettings(page: args as? String)
            return (nil, nil)
        case "openPanel":
            let only = args as? String
            (NSApp.delegate as? AppDelegate)?.openPanel(files: only != "folder", folders: only != "file")
            return (nil, nil)
        case "openInEditor":
            guard let path = args as? String else { return (nil, "openInEditor needs a path") }
            Editors.open(path)
            return (nil, nil)
        case "writeFile":
            // The Markdown editor saving: { saved: true }, or { changed: what the file holds now }.
            guard let a = args as? [String: Any], let path = a["path"] as? String, let text = a["text"] as? String
            else { return (nil, "writeFile needs a path and a text") }
            switch FileWriter.write(path: path, text: text, expected: a["expected"] as? String) {
            case .saved: return (["saved": true], nil)
            case .changed(let current): return (["changed": current], nil)
            case .failed(let problem): return (nil, problem)
            }
        case "branches":
            guard let path = args as? String else { return (nil, "branches needs a path") }
            return (await Task.detached { Git.branches(at: URL(filePath: path)) }.value?.json, nil)
        case "github":
            // The header's GitHub button: the branch's page when it has been pushed, else the repo's.
            guard let path = args as? String else { return (nil, "github needs a path") }
            let page = await Task.detached { GitHub.page(at: URL(filePath: path))?.absoluteString }.value
            return (page, nil)
        case "switchBranch":
            // A branch picked in an item's branch menu: checked out in its folder.
            guard let a = args as? [String: Any], let path = a["path"] as? String, let branch = a["branch"] as? String
            else { return (nil, "switchBranch needs a path and a branch") }
            if let problem = await Task.detached(operation: { Git.switchBranch(at: URL(filePath: path), to: branch) }).value {
                return (nil, problem)
            }
            state.refreshBranches()
            return (true, nil)
        case "openWorktree":
            // Another worktree picked in the menu: its folder takes the item's place.
            guard let a = args as? [String: Any], let from = a["from"] as? String, let to = a["to"] as? String
            else { return (nil, "openWorktree needs from and to") }
            state.replace(from, with: URL(filePath: to))
            return (nil, nil)
        case "createEntry":
            // A file or folder named in the tree.
            guard let a = args as? [String: Any], let folder = a["folder"] as? String, let name = a["name"] as? String
            else { return (nil, "createEntry needs a folder and a name") }
            return FileOps.json(FileOps.create(in: folder, name: name, directory: a["directory"] as? Bool ?? false))
        case "renameEntry":
            guard let a = args as? [String: Any], let path = a["path"] as? String, let name = a["name"] as? String
            else { return (nil, "renameEntry needs a path and a name") }
            return FileOps.json(FileOps.rename(path, to: name))
        case "moveEntries", "copyEntries":
            // Rows dragged in the tree (moved), or files from Finder dropped on it (copied).
            guard let a = args as? [String: Any], let paths = a["paths"] as? [String], let folder = a["folder"] as? String
            else { return (nil, "\(name) needs paths and a folder") }
            switch FileOps.transfer(paths, into: folder, copy: name == "copyEntries") {
            case .success(let moved): return (moved, nil)
            case .failure(let problem): return (nil, problem.message)
            }
        case "removeRecent":
            // A recent item's × in ⌃R's list.
            guard let path = args as? String else { return (nil, "removeRecent needs a path") }
            Recents.remove(path)
            send("state", snapshot)
            return (nil, nil)
        case "openPaths":
            // Files dropped on the window away from the tree: they open as items.
            for path in args as? [String] ?? [] { state.open(URL(filePath: path)) }
            return (nil, nil)
        case "duplicateEntry":
            guard let path = args as? String else { return (nil, "duplicateEntry needs a path") }
            return FileOps.json(FileOps.duplicate(path))
        case "trashEntry":
            guard let path = args as? String else { return (nil, "trashEntry needs a path") }
            return FileOps.json(FileOps.trash(path))
        case "setTask":
            // A checkbox clicked in a Markdown preview.
            guard let a = args as? [String: Any], let path = a["path"] as? String, let line = a["line"] as? Int,
                  let checked = a["checked"] as? Bool else { return (nil, "setTask needs a path, a line and checked") }
            if let problem = TaskList.set(path: path, line: line, checked: checked) { return (nil, problem) }
            return (true, nil)
        case "commands":
            return (Commands.list(), nil)
        case "runCommand":
            guard let id = args as? String else { return (nil, "runCommand needs an id") }
            Commands.run(id)
            return (nil, nil)
        case "openDoopBox":
            DoopBox.open()
            return (nil, nil)
        case "revealInFinder":
            guard let path = args as? String else { return (nil, "revealInFinder needs a path") }
            NSWorkspace.shared.activateFileViewerSelecting([URL(filePath: path)])
            return (nil, nil)
        case "contextMenu":
            guard let a = args as? [String: Any], let path = a["path"] as? String,
                  let kind = (a["kind"] as? String).flatMap(ContextMenu.Kind.init(rawValue:))
            else { return (nil, "contextMenu needs a path and a kind") }
            ContextMenu.show(for: path, kind: kind, in: webView,
                             onClose: { [weak self] in self?.state.close(path) },
                             onEdit: { [weak self] action in self?.send("treeEdit", ["action": action, "path": path]) })
            // Opening with another editor makes it the default, which the header shows.
            send("state", snapshot)
            return (nil, nil)
        case "openFile":
            // A link in a document to another file beside it.
            guard let path = args as? String, FileManager.default.fileExists(atPath: path) else {
                return (nil, "no such file")
            }
            state.open(URL(filePath: path))
            return (nil, nil)
        case "openURL":
            guard let string = args as? String, let url = URL(string: string), Self.isExternal(url) else {
                return (nil, "not a web link")
            }
            NSWorkspace.shared.open(url)
            return (nil, nil)
        case "dragRegions":
            webView.setDragRegions(args as? [String: Any] ?? [:])
            return (nil, nil)
        default:
            return (nil, "unknown call: \(name)")
        }
    }
}
