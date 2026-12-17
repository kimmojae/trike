import AppKit
import ServiceManagement
import WebKit

/// The Settings window (⌘,): the same web page as the main window, opened with `?settings`,
/// in a window of its own as Mac apps have it: the default editor, the default app for
/// Markdown, the theme.
@MainActor
final class SettingsWindow: NSObject, WKScriptMessageHandlerWithReply {
    let window: NSWindow
    private let webView: TrikeWebView
    private var pageReady = false
    private var appearanceObservation: NSKeyValueObservation?
    /// A theme was picked; the main window takes it up.
    var onThemeChange: (() -> Void)?
    /// Another editor was picked; the main window's Open in button follows.
    var onEditorChange: (() -> Void)?
    /// Doop's address was set; the main window shows or hides its Design mode.
    var onDoopChange: (() -> Void)?

    override init() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(WebSchemeHandler(), forURLScheme: WebSchemeHandler.scheme)
        webView = TrikeWebView(frame: .zero, configuration: config)
        webView.isInspectable = true
        webView.setValue(false, forKey: "drawsBackground")

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 760, height: 620),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        // An empty toolbar makes the title bar as tall as Rex's Settings, the traffic lights in
        // line with the page's title.
        window.toolbar = NSToolbar(identifier: "Settings")
        window.toolbarStyle = .unified
        window.titlebarSeparatorStyle = .none
        window.title = "Settings"
        window.minSize = NSSize(width: 520, height: 400)
        window.isReleasedWhenClosed = false
        window.contentView = webView
        window.setFrameAutosaveName("Settings")
        if !window.setFrameUsingName("Settings") { window.center() }

        super.init()

        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "trike")
        appearanceObservation = NSApp.observe(\.effectiveAppearance) { [weak self] _, _ in
            MainActor.assumeIsolated { self?.refresh() }
        }
        var components = URLComponents(url: MainWindow.pageURL, resolvingAgainstBaseURL: false)
        components?.queryItems = [URLQueryItem(name: "settings", value: nil)]
        if let url = components?.url { webView.load(URLRequest(url: url)) }
    }

    /// Shows the window, at `page` (general, spaces, …) when one is named.
    func show(page: String? = nil) {
        if let page {
            if pageReady {
                webView.callAsyncJavaScript("window.trike.emit('openPage', page)", arguments: ["page": page], in: nil, in: .page)
            } else {
                pendingPage = page
            }
        }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    /// A page asked for before the page was ready, for `hello` to answer with.
    private var pendingPage: String?

    /// Sends the themes again: the appearance changed, or Rex's theme may have.
    func refresh() {
        guard pageReady else { return }
        webView.callAsyncJavaScript("window.trike.emit(type, payload)",
                                    arguments: ["type": "settings", "payload": snapshot],
                                    in: nil, in: .page)
    }

    private var snapshot: [String: Any] {
        let dark = NSApp.effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        return [
            "theme": RexThemes.current(dark: dark)?.json ?? NSNull(),
            "themes": RexThemes.all().map(\.json),
            "dark": dark,
            "appearance": Appearance.mode.rawValue,
            "chosen": ["light": orNull(RexThemes.chosen(dark: false)), "dark": orNull(RexThemes.chosen(dark: true))],
            "rex": ["light": orNull(RexThemes.rexChoice(dark: false)), "dark": orNull(RexThemes.rexChoice(dark: true))],
            "editors": Editors.all.map(\.json),
            "editor": orNull(Editors.preferred?.id),
            "markdownDefault": (NSApp.delegate as? AppDelegate)?.isMarkdownDefault ?? false,
            "commandInstalled": CommandLineTool.isInstalled,
            "openAtLogin": SMAppService.mainApp.status == .enabled,
            "wrap": WordWrap.on,
            "spaces": Spaces.all.map(\.json),
            "defaultSpace": Spaces.fallbackJSON,
            "home": NSHomeDirectory(),
            "doop": orNull(Integrations.doopURL),
            "doopOn": Integrations.doopOn,
            "rexOn": Integrations.rexOn,
            "rexInstalled": RexSessions.tool != nil,
            "rexIcon": orNull(appIcon(RexThemes.rexBundleID)),
            "version": orNull(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String),
        ]
    }

    /// An installed app's icon as macOS shows it, read from the app rather than shipped here.
    private func appIcon(_ bundleID: String) -> String? {
        guard let app = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundleID),
              let png = NSWorkspace.shared.icon(forFile: app.path).png(side: 40) else { return nil }
        return "data:image/png;base64," + png.base64EncodedString()
    }

    private static var siteIcons: [URL: String] = [:]

    /// A site's own icon, the large one for home screens first, as a data URL: Doop is a web
    /// app, so its icon comes from the Doop the user set rather than from an app installed.
    private static func siteIcon(_ origin: URL) async -> String? {
        if let icon = siteIcons[origin] { return icon }
        for path in ["/apple-touch-icon.png", "/favicon.png", "/favicon.ico"] {
            guard let url = URL(string: path, relativeTo: origin),
                  let (data, response) = try? await URLSession.shared.data(from: url),
                  (response as? HTTPURLResponse)?.statusCode == 200,
                  let png = NSImage(data: data)?.png(side: 56) else { continue }
            let icon = "data:image/png;base64," + png.base64EncodedString()
            siteIcons[origin] = icon
            return icon
        }
        return nil
    }

    private func orNull(_ value: String?) -> Any { value.map { $0 as Any } ?? NSNull() }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let body = message.body as? [String: Any], let name = body["name"] as? String else {
            return (nil, "bad message")
        }
        let args = body["args"]
        switch name {
        case "hello":
            pageReady = true
            var first = snapshot
            first["openPage"] = pendingPage ?? NSNull()
            pendingPage = nil
            return (first, nil)
        case "setTheme":
            // An id, or null to follow Rex again.
            guard let a = args as? [String: Any], let appearance = a["appearance"] as? String
            else { return (nil, "setTheme needs an appearance") }
            RexThemes.choose(a["id"] as? String, dark: appearance == "dark")
            onThemeChange?()
            refresh()
            return (nil, nil)
        case "setAppearance":
            guard let mode = (args as? String).flatMap(Appearance.Mode.init(rawValue:)) else {
                return (nil, "setAppearance takes auto, light or dark")
            }
            Appearance.set(mode)
            refresh()
            return (nil, nil)
        case "setEditor":
            guard let id = args as? String else { return (nil, "setEditor needs an id") }
            Editors.prefer(id)
            onEditorChange?()
            refresh()
            return (nil, nil)
        case "setDoop":
            // An address such as http://localhost:4300.
            let text = (args as? String ?? "").trimmingCharacters(in: .whitespaces)
            Integrations.doopURL = text.isEmpty ? nil : text
            onDoopChange?()
            refresh()
            return (nil, nil)
        case "doopIcon":
            guard let address = args as? String, let origin = URL(string: address) else { return (nil, nil) }
            return (await Self.siteIcon(origin), nil)
        case "setDoopOn":
            Integrations.doopOn = args as? Bool ?? false
            onDoopChange?()
            refresh()
            return (nil, nil)
        case "addSpace", "chooseSpaceFolder":
            // A folder for a new space, named after it, or another folder for space `args`.
            let index = args as? Int
            let panel = NSOpenPanel()
            panel.canChooseFiles = false
            panel.canChooseDirectories = true
            panel.prompt = "Choose"
            guard await panel.beginSheetModal(for: window) == .OK, let url = panel.url else { return (nil, nil) }
            let folder = url.standardizedFileURL.path
            var spaces = Spaces.all
            if let index, spaces.indices.contains(index) {
                spaces[index].folder = folder
            } else {
                spaces.append(.init(name: url.lastPathComponent, folder: folder, icon: Spaces.defaultIcon))
            }
            Spaces.all = spaces
            onEditorChange?()
            refresh()
            return (nil, nil)
        case "renameSpace":
            // Space `index`, or Default with no index.
            guard let a = args as? [String: Any],
                  let name = (a["name"] as? String)?.trimmingCharacters(in: .whitespaces), !name.isEmpty
            else { return (nil, nil) }
            if let index = a["index"] as? Int {
                var spaces = Spaces.all
                guard spaces.indices.contains(index) else { return (nil, nil) }
                spaces[index].name = name
                Spaces.all = spaces
            } else if let fallback = Spaces.fallback {
                Spaces.fallback = (name, fallback.icon)
            }
            onEditorChange?()
            refresh()
            return (nil, nil)
        case "setSpaceIcon":
            // An SF Symbol for space `index`, or for Default with no index; or Trike's mark.
            // Only a name macOS has a symbol for: one typed wrong would show nothing.
            guard let a = args as? [String: Any], let icon = a["icon"] as? String,
                  icon == "trike" || NSImage(systemSymbolName: icon, accessibilityDescription: nil) != nil
            else { return (nil, nil) }
            if let index = a["index"] as? Int {
                var spaces = Spaces.all
                guard spaces.indices.contains(index) else { return (nil, nil) }
                spaces[index].icon = icon
                Spaces.all = spaces
            } else if let fallback = Spaces.fallback {
                Spaces.fallback = (fallback.name, icon)
            }
            onEditorChange?()
            refresh()
            return (nil, nil)
        case "removeSpace":
            // Space `index`, or Default with none; one space always stays.
            guard Spaces.names.count > 1 else { return (nil, nil) }
            if let index = args as? Int {
                var spaces = Spaces.all
                guard spaces.indices.contains(index) else { return (nil, nil) }
                spaces.remove(at: index)
                Spaces.all = spaces
            } else {
                Spaces.fallback = nil
            }
            onEditorChange?()
            refresh()
            return (nil, nil)
        case "addDefaultSpace":
            Spaces.fallback = ("Default", "trike")
            onEditorChange?()
            refresh()
            return (nil, nil)
        case "setWrap":
            WordWrap.on = args as? Bool ?? false
            onEditorChange?()
            refresh()
            return (nil, nil)
        case "setRexOn":
            Integrations.rexOn = args as? Bool ?? false
            refresh()
            return (nil, nil)
        case "installCommand":
            if let error = CommandLineTool.install() {
                let alert = NSAlert()
                alert.messageText = "The trike command couldn't be installed"
                alert.informativeText = error
                alert.beginSheetModal(for: window) { _ in }
            }
            refresh()
            return (nil, nil)
        case "setOpenAtLogin":
            // Trike opens with the Mac as a login item, listed in System Settings › General.
            do {
                if args as? Bool ?? false {
                    try SMAppService.mainApp.register()
                } else {
                    try await SMAppService.mainApp.unregister()
                }
            } catch {
                let alert = NSAlert()
                alert.messageText = "Open at Login couldn't be changed"
                alert.informativeText = error.localizedDescription
                alert.beginSheetModal(for: window) { _ in }
            }
            refresh()
            return (nil, nil)
        case "makeMarkdownDefault":
            (NSApp.delegate as? AppDelegate)?.makeMarkdownDefault(nil)
            return (nil, nil)
        case "dragRegions":
            webView.setDragRegions(args as? [String: Any] ?? [:])
            return (nil, nil)
        default:
            return (nil, nil)
        }
    }
}
