import AppKit
import WebKit

/// The browser mode's pages: a native web view laid over the card where the page leaves room
/// for it, one per open folder so each keeps its page and history. A dev server's page may
/// refuse to load in a frame, so it gets a web view of its own rather than an iframe.
@MainActor
final class Browsers: NSObject, WKNavigationDelegate, WKUIDelegate {
    private weak var host: NSView?
    private var views: [String: WKWebView] = [:]
    private var errors: [String: String] = [:]
    private var requested: [String: URL] = [:]
    private var readAccess: [String: URL] = [:]
    private var observations: [String: [NSKeyValueObservation]] = [:]
    /// Tells the page where a folder's browser is: its address, title, history and errors.
    var onState: ((_ state: [String: Any]) -> Void)?

    init(host: NSView) {
        self.host = host
    }

    /// Shows the browser of `key` in `rect` (page coordinates), loading `url` when it has
    /// none yet. A file on disk (an HTML file shown rendered) may read the files under
    /// `readAccess`, so its stylesheets, scripts and images load.
    func show(key: String, rect: CGRect, url: URL?, readAccess: URL? = nil) {
        let view = views[key] ?? make(key)
        for (other, otherView) in views where other != key { otherView.isHidden = true }
        place(view, rect)
        view.isHidden = false
        if let readAccess { self.readAccess[key] = readAccess }
        if let url, view.url == nil { load(view, key, url) }
    }

    func hide() {
        views.values.forEach { $0.isHidden = true }
    }

    /// Lets go of the browser of `key`, a tab closed, and its page.
    func close(key: String) {
        views.removeValue(forKey: key)?.removeFromSuperview()
        observations[key] = nil
        errors[key] = nil
        requested[key] = nil
        readAccess[key] = nil
    }

    func go(key: String, action: String, url: String?) {
        guard let view = views[key] ?? (action == "load" ? make(key) : nil) else { return }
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

    private func load(_ view: WKWebView, _ key: String, _ url: URL) {
        errors[key] = nil
        requested[key] = url
        if url.isFileURL {
            view.loadFileURL(url, allowingReadAccessTo: readAccess[key] ?? url.deletingLastPathComponent())
        } else {
            view.load(URLRequest(url: url))
        }
    }

    /// Page coordinates start at the top left; the host may count from the bottom.
    private func place(_ view: WKWebView, _ rect: CGRect) {
        guard let host else { return }
        let y = host.isFlipped ? rect.minY : host.bounds.height - rect.maxY
        view.frame = CGRect(x: rect.minX, y: y, width: rect.width, height: rect.height)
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
        host?.addSubview(view)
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
        emit(key)
    }

    /// Links that ask for a new window open in the same one.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { webView.load(URLRequest(url: url)) }
        return nil
    }
}
