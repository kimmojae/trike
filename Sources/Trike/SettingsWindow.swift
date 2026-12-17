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
    /// Something the main window shows was changed: the editor for its Open in button, the
    /// spaces, word wrap, Doop for its Design mode.
    var onStateChange: (() -> Void)?

    override init() {
        (window, webView) = TrikeWebView.window("Settings", size: NSSize(width: 760, height: 620),
                                                minSize: NSSize(width: 520, height: 400))
        super.init()

        webView.configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "trike")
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
            if pageReady { webView.emit("openPage", page) } else { pendingPage = page }
        }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    /// A page asked for before the page was ready, for `hello` to answer with.
    private var pendingPage: String?

    /// Sends the themes again: the appearance changed, or Rex's theme may have.
    func refresh() {
        guard pageReady else { return }
        webView.emit("settings", snapshot)
    }

    /// Tells the main window, and sends the settings again.
    private func changed() {
        onStateChange?()
        refresh()
    }

    private var snapshot: [String: Any] {
        let dark = Appearance.isDark
        let themes = RexThemes.all()
        return [
            "theme": RexThemes.current(dark: dark, among: themes)?.json ?? NSNull(),
            "themes": themes.map(\.json),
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
            "version": orNull(AboutWindow.shortVersion),
        ]
    }

    /// An installed app's icon as macOS shows it, read from the app rather than shipped here.
    private func appIcon(_ bundleID: String) -> String? {
        guard let app = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundleID),
              let png = NSWorkspace.shared.icon(forFile: app.path).png(side: 40) else { return nil }
        return png.pngDataURL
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
            let icon = png.pngDataURL
            siteIcons[origin] = icon
            return icon
        }
        return nil
    }

    private func orNull(_ value: String?) -> Any { value.map { $0 as Any } ?? NSNull() }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        await webView.answer(message, handle)
    }

    private func handle(_ name: String, _ args: Any?) async throws -> Any? {
        switch name {
        case "hello":
            pageReady = true
            var first = snapshot
            first["openPage"] = pendingPage ?? NSNull()
            pendingPage = nil
            return first
        case "setTheme":
            // An id, or null to follow Rex again.
            guard let a = args as? [String: Any], let appearance = a["appearance"] as? String
            else { throw Problem("setTheme needs an appearance") }
            RexThemes.choose(a["id"] as? String, dark: appearance == "dark")
            onThemeChange?()
            refresh()
        case "setAppearance":
            guard let mode = (args as? String).flatMap(Appearance.Mode.init(rawValue:)) else {
                throw Problem("setAppearance takes auto, light or dark")
            }
            Appearance.set(mode)
            refresh()
        case "setEditor":
            Editors.prefer(try arg(args, "setEditor needs an id"))
            changed()
        case "setDoop":
            // An address such as http://localhost:4300.
            let text = (args as? String ?? "").trimmingCharacters(in: .whitespaces)
            Integrations.doopURL = text.isEmpty ? nil : text
            changed()
        case "doopIcon":
            guard let address = args as? String, let origin = URL(string: address) else { return nil }
            return await Self.siteIcon(origin)
        case "setDoopOn":
            Integrations.doopOn = args as? Bool ?? false
            changed()
        case "addSpace", "chooseSpaceFolder":
            // A folder for a new space, named after it, or another folder for space `args`.
            let index = args as? Int
            let panel = NSOpenPanel()
            panel.canChooseFiles = false
            panel.canChooseDirectories = true
            panel.prompt = "Choose"
            guard await panel.beginSheetModal(for: window) == .OK, let url = panel.url else { return nil }
            let folder = url.standardizedFileURL.path
            var spaces = Spaces.all
            if let index, spaces.indices.contains(index) {
                spaces[index].folder = folder
            } else {
                spaces.append(.init(name: url.lastPathComponent, folder: folder, icon: Spaces.defaultIcon))
            }
            Spaces.all = spaces
            changed()
        case "renameSpace":
            // Space `index`, or Default with no index.
            guard let a = args as? [String: Any],
                  let name = (a["name"] as? String)?.trimmingCharacters(in: .whitespaces), !name.isEmpty,
                  Spaces.update(a["index"] as? Int, name: name)
            else { return nil }
            changed()
        case "setSpaceIcon":
            // An SF Symbol for space `index`, or for Default with no index; or Trike's mark.
            // Only a name macOS has a symbol for: one typed wrong would show nothing.
            guard let a = args as? [String: Any], let icon = a["icon"] as? String,
                  icon == "trike" || NSImage(systemSymbolName: icon, accessibilityDescription: nil) != nil,
                  Spaces.update(a["index"] as? Int, icon: icon)
            else { return nil }
            changed()
        case "removeSpace":
            // Space `index`, or Default with none; one space always stays.
            guard Spaces.names.count > 1, Spaces.remove(args as? Int) else { return nil }
            changed()
        case "addDefaultSpace":
            Spaces.fallback = ("Default", "trike")
            changed()
        case "setWrap":
            WordWrap.on = args as? Bool ?? false
            changed()
        case "setRexOn":
            Integrations.rexOn = args as? Bool ?? false
            refresh()
        case "installCommand":
            if let error = CommandLineTool.install() {
                let alert = NSAlert()
                alert.messageText = "The trike command couldn't be installed"
                alert.informativeText = error
                alert.beginSheetModal(for: window) { _ in }
            }
            refresh()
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
        case "makeMarkdownDefault":
            (NSApp.delegate as? AppDelegate)?.makeMarkdownDefault(nil)
        default:
            break
        }
        return nil
    }
}
