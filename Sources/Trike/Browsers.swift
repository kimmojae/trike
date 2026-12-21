import AppKit
import WebKit

/// The browser mode's pages: a native web view laid over the card where the page leaves room
/// for it, one per open folder so each keeps its page and history. A dev server's page may
/// refuse to load in a frame, so it gets a web view of its own rather than an iframe. One left
/// hidden a while lets its page go, so pages not looked at don't keep running; it loads again
/// at the same address once shown.
@MainActor
final class Browsers: NSObject, WKNavigationDelegate, WKUIDelegate {
    private weak var host: NSView?
    private var views: [String: WKWebView] = [:]
    private var errors: [String: String] = [:]
    private var requested: [String: URL] = [:]
    private var readAccess: [String: URL] = [:]
    private var observations: [String: [NSKeyValueObservation]] = [:]
    private var styles: [String: String] = [:]
    /// Each page's icon as a data URL, and the site (host and port) it came from: kept while the
    /// browser stays on that site, so it doesn't blink between its pages, and not fetched again.
    private var icons: [String: (host: String, url: String)] = [:]
    /// When each hidden view was hidden, and the address of each let go, to load once shown.
    private var hiddenSince: [String: Date] = [:]
    private var resume: [String: URL] = [:]
    private var sweep: Timer?
    private static let keepHidden: TimeInterval = 5 * 60
    /// Tells the page where a folder's browser is: its address, title, history and errors.
    var onState: ((_ state: [String: Any]) -> Void)?

    init(host: NSView) {
        self.host = host
    }

    /// Shows the browser of `key` in `rect` (page coordinates), loading `url` when it has
    /// none yet. A file on disk (an HTML file shown rendered) may read the files under
    /// `readAccess`, so its stylesheets, scripts and images load. `style`, CSS the page added
    /// (an HTML file gets Trike's thin scroll bars), goes into every page the view loads.
    func show(key: String, rect: CGRect, url: URL?, readAccess: URL? = nil, style: String? = nil) {
        let view = views[key] ?? make(key)
        if let style, styles[key] != style {
            styles[key] = style
            addStyle(style, to: view)
        }
        for (other, otherView) in views where other != key { conceal(other, otherView) }
        host?.overlay(view, at: rect)
        view.isHidden = false
        hiddenSince[key] = nil
        if let readAccess { self.readAccess[key] = readAccess }
        if view.url == nil, let target = resume.removeValue(forKey: key) ?? url { load(view, key, target) }
    }

    func hide() {
        views.forEach { conceal($0.key, $0.value) }
    }

    private func conceal(_ key: String, _ view: WKWebView) {
        view.isHidden = true
        if hiddenSince[key] == nil { hiddenSince[key] = Date() }
        if sweep == nil {
            sweep = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in
                MainActor.assumeIsolated { self?.letGo() }
            }
        }
    }

    /// Lets go of the pages hidden longer than `keepHidden`, keeping where each was.
    private func letGo() {
        let now = Date()
        for (key, since) in hiddenSince where now.timeIntervalSince(since) > Self.keepHidden {
            guard let view = views.removeValue(forKey: key) else { continue }
            resume[key] = view.url ?? requested[key]
            view.removeFromSuperview()
            observations[key] = nil
            hiddenSince[key] = nil
            // Its style goes in again with the next view.
            styles[key] = nil
        }
        if hiddenSince.isEmpty {
            sweep?.invalidate()
            sweep = nil
        }
    }

    /// Lets go of the browser of `key`, a tab closed, and its page.
    func close(key: String) {
        views.removeValue(forKey: key)?.removeFromSuperview()
        observations[key] = nil
        errors[key] = nil
        requested[key] = nil
        readAccess[key] = nil
        icons[key] = nil
        styles[key] = nil
        hiddenSince[key] = nil
        resume[key] = nil
    }

    func go(key: String, action: String, url: String?) {
        guard let view = views[key] ?? (action == "load" || resume[key] != nil ? make(key) : nil) else { return }
        // A page let go comes back where it was, whatever was asked.
        if view.url == nil, action != "load", let last = resume.removeValue(forKey: key) {
            load(view, key, last)
            return emit(key)
        }
        switch action {
        case "back": view.goBack()
        case "forward": view.goForward()
        case "reload":
            // A page that never loaded has nothing to reload; ask for it again.
            if view.url == nil, let last = requested[key] { load(view, key, last) } else { view.reload() }
        case "load": if let url, let target = URL(string: url) { load(view, key, target) }
        default: break
        }
        emit(key)
    }

    /// Selects the next (or previous) match of `text` in the page of `key`, wrapping around;
    /// false when there is none.
    func find(key: String, text: String, caseSensitive: Bool, backwards: Bool) async -> Bool {
        guard let view = views[key] else { return false }
        let config = WKFindConfiguration()
        config.caseSensitive = caseSensitive
        config.backwards = backwards
        config.wraps = true
        return (try? await view.find(text, configuration: config).matchFound) ?? false
    }

    /// Runs `script` (an async function body taking `args`) in the page of `key`, apart from
    /// the page's own scripts, and returns what it returns.
    func run(key: String, script: String, args: [String: Any]) async -> Any? {
        guard let view = views[key] else { return nil }
        return try? await view.callAsyncJavaScript(script, arguments: args, in: nil, contentWorld: .defaultClient)
    }

    /// `css` in a style element of its own, in the page now and in each page loaded after.
    private func addStyle(_ css: String, to view: WKWebView) {
        let script = """
        (() => {
          let el = document.getElementById('trike-style')
          if (!el) { el = document.createElement('style'); el.id = 'trike-style'; document.documentElement.appendChild(el) }
          el.textContent = css
        })()
        """
        let source = "const css = \(Self.jsString(css));\n" + script
        let controller = view.configuration.userContentController
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentEnd, forMainFrameOnly: true, in: .defaultClient))
        view.evaluateJavaScript(source, in: nil, in: .defaultClient)
    }

    private static func jsString(_ text: String) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: [text])) ?? Data("[\"\"]".utf8)
        return String(decoding: data, as: UTF8.self) + "[0]"
    }

    /// A page that failed keeps its error until another commits, so what shows the error (and
    /// waits on it, as the Design mode for Doop starting) isn't taken away by each try.
    private func load(_ view: WKWebView, _ key: String, _ url: URL) {
        requested[key] = url
        if url.isFileURL {
            view.loadFileURL(url, allowingReadAccessTo: readAccess[key] ?? url.deletingLastPathComponent())
        } else {
            view.load(URLRequest(url: url))
        }
    }

    private func make(_ key: String) -> WKWebView {
        let view = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        view.isInspectable = true
        view.isHidden = true
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsBackForwardNavigationGestures = true
        // The card's bottom corners are round; so is the page laid in them.
        view.wantsLayer = true
        view.layer?.cornerRadius = 9
        view.layer?.maskedCorners = view.isFlipped
            ? [.layerMinXMaxYCorner, .layerMaxXMaxYCorner]
            : [.layerMinXMinYCorner, .layerMaxXMinYCorner]
        views[key] = view
        observations[key] = [
            watch(view, \.url, key), watch(view, \.title, key), watch(view, \.isLoading, key),
            watch(view, \.canGoBack, key), watch(view, \.canGoForward, key),
        ]
        return view
    }

    private func watch<Value>(_ view: WKWebView, _ path: KeyPath<WKWebView, Value>, _ key: String) -> NSKeyValueObservation {
        view.observe(path) { [weak self] _, _ in MainActor.assumeIsolated { self?.emit(key) } }
    }

    private func emit(_ key: String) {
        guard let view = views[key] else { return }
        onState?([
            "key": key,
            "url": view.url?.absoluteString ?? NSNull(),
            "title": view.title ?? NSNull(),
            "loading": view.isLoading,
            "canGoBack": view.canGoBack,
            "canGoForward": view.canGoForward,
            "error": errors[key] ?? NSNull(),
            "icon": icons[key]?.url ?? NSNull(),
        ])
    }

    private func key(of webView: WKWebView) -> String? {
        views.first { $0.value === webView }?.key
    }

    // MARK: WKNavigationDelegate, WKUIDelegate

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) {
        guard let key = key(of: webView), (error as NSError).code != NSURLErrorCancelled else { return }
        errors[key] = error.localizedDescription
        emit(key)
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        guard let key = key(of: webView) else { return }
        errors[key] = nil
        if icons[key]?.host != Self.site(of: webView.url) { icons[key] = nil }
        emit(key)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard let key = key(of: webView), let page = webView.url, let host = Self.site(of: page),
              page.scheme == "http" || page.scheme == "https", icons[key]?.host != host else { return }
        Task { await findIcon(webView, key, page, host) }
    }

    /// Where a page is for its icon: its host and port, as two dev servers on localhost differ.
    private static func site(of url: URL?) -> String? {
        guard let host = url?.host() else { return nil }
        return url?.port.map { "\(host):\($0)" } ?? host
    }

    /// The icon the page names in its head, else the site's /favicon.ico, sent small.
    private func findIcon(_ view: WKWebView, _ key: String, _ page: URL, _ host: String) async {
        let named = try? await view.evaluateJavaScript(
            "[...document.querySelectorAll('link[rel~=icon], link[rel=apple-touch-icon]')]"
                + ".sort((a, b) => a.rel.includes('apple') - b.rel.includes('apple'))[0]?.href ?? null",
            in: nil, contentWorld: .defaultClient)
        var candidates = [(named as? String).flatMap(URL.init(string:))].compactMap { $0 }
        if let root = URL(string: "/favicon.ico", relativeTo: page) { candidates.append(root) }
        for url in candidates {
            guard let (data, _) = try? await URLSession.shared.data(from: url),
                  let image = NSImage(data: data), let png = image.png(side: 32) else { continue }
            guard views[key] === view, Self.site(of: view.url) == host else { return }
            icons[key] = (host, png.pngDataURL)
            emit(key)
            return
        }
    }

    /// Links that ask for a new window open in the same one.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { webView.load(URLRequest(url: url)) }
        return nil
    }
}

extension NSImage {
    /// The image drawn in a square `side` pixels across, as PNG.
    func png(side: Int) -> Data? {
        NSBitmapImageRep.drawn(side, side) { draw(in: NSRect(x: 0, y: 0, width: side, height: side)) }?
            .representation(using: .png, properties: [:])
    }
}

extension NSBitmapImageRep {
    /// A clear bitmap `width` by `height` pixels with `draw` drawn in it, taking `size` points
    /// (one point a pixel unless given).
    static func drawn(_ width: Int, _ height: Int, size: NSSize? = nil, _ draw: () -> Void) -> NSBitmapImageRep? {
        guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height, bitsPerSample: 8,
                                         samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                                         bytesPerRow: 0, bitsPerPixel: 0) else { return nil }
        if let size { rep.size = size }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        draw()
        NSGraphicsContext.restoreGraphicsState()
        return rep
    }
}

extension Data {
    /// These PNG bytes as a data URL the page can show.
    var pngDataURL: String { "data:image/png;base64," + base64EncodedString() }
}
