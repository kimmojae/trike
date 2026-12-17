import AppKit
import WebKit

/// A web view that drags the window from the regions the page reports (web/src/drag.ts),
/// since WKWebView has no `-webkit-app-region`.
final class TrikeWebView: WKWebView {
    private var drag: [CGRect] = []
    private var holes: [CGRect] = []

    /// A window the page fills under a transparent title bar, called and kept where it was left
    /// by `name`.
    static func window(_ name: String, size: NSSize, minSize: NSSize) -> (NSWindow, TrikeWebView) {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(WebSchemeHandler(), forURLScheme: WebSchemeHandler.scheme)
        let webView = TrikeWebView(frame: .zero, configuration: config)
        webView.isInspectable = true
        // Let the window colour show until the page paints, instead of a white flash.
        webView.setValue(false, forKey: "drawsBackground")

        let window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                              backing: .buffered, defer: false)
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        // An empty toolbar makes the title bar as tall as Rex's, with the traffic lights in
        // the same place, in line with the page's title. Clicks there still go to the page.
        window.toolbar = NSToolbar(identifier: name)
        window.toolbarStyle = .unified
        window.titlebarSeparatorStyle = .none
        window.title = name
        window.minSize = minSize
        window.isReleasedWhenClosed = false
        // The page in a view of its own, so the views laid over it (Overlay.swift) sit beside it.
        let holder = NSView()
        webView.autoresizingMask = [.width, .height]
        holder.addSubview(webView)
        window.contentView = holder
        webView.frame = holder.bounds
        window.initialFirstResponder = webView
        window.setFrameAutosaveName(name)
        if !window.setFrameUsingName(name) { window.center() }
        return (window, webView)
    }

    /// Hands the page an event (`on(type, …)` in web/src/bridge.ts).
    func emit(_ type: String, _ payload: Any?) {
        callAsyncJavaScript("window.trike?.emit(type, payload)",
                            arguments: ["type": type, "payload": payload ?? NSNull()], in: nil, in: .page)
    }

    /// Answers a call from the page (`call(name, args)` in web/src/bridge.ts) with what `handle`
    /// returns, or the problem it throws. The page's drag regions are taken here, for any page.
    func answer(_ message: WKScriptMessage,
                _ handle: @MainActor (_ name: String, _ args: Any?) async throws -> Any?) async -> (Any?, String?) {
        guard let body = message.body as? [String: Any], let name = body["name"] as? String else {
            return (nil, "bad message")
        }
        if name == "dragRegions" {
            setDragRegions(body["args"] as? [String: Any] ?? [:])
            return (nil, nil)
        }
        do {
            return (try await handle(name, body["args"]), nil)
        } catch let problem as Problem {
            return (nil, problem.message)
        } catch {
            return (nil, error.localizedDescription)
        }
    }

    private func setDragRegions(_ regions: [String: Any]) {
        func rects(_ key: String) -> [CGRect] {
            (regions[key] as? [[String: Double]] ?? []).compactMap { CGRect(page: $0) }
        }
        drag = rects("drag")
        holes = rects("holes")
    }

    override func mouseDown(with event: NSEvent) {
        let point = pagePoint(fromWindow: event.locationInWindow)
        guard drag.contains(where: { $0.contains(point) }), !holes.contains(where: { $0.contains(point) }) else {
            return super.mouseDown(with: event)
        }
        if event.clickCount == 2 {
            titleBarDoubleClick()
        } else {
            window?.performDrag(with: event)
        }
    }

    // MARK: Swipes

    /// Tells the page when the fingers touch the trackpad to scroll and when they lift, which a
    /// wheel event doesn't say: a swipe between the sidebar's spaces settles only once they lift,
    /// and the coasting after it is no part of it.
    override func scrollWheel(with event: NSEvent) {
        super.scrollWheel(with: event)
        let phase: String? = switch event.phase {
        case .began: "began"
        case .ended, .cancelled: "ended"
        default: nil
        }
        guard let phase else { return }
        emit("swipe", phase)
    }

    // MARK: Files dropped on the window

    /// Files and folders dropped on the window, with where in the page: the page puts them in
    /// the tree's folder there, or opens them as items.
    var onDropFiles: (([URL], CGPoint) -> Void)?
    /// Where files are dragged over the page, or nil once they leave or drop, so the page can
    /// show what will take them.
    var onDropOver: ((CGPoint?) -> Void)?

    private func fileURLs(_ info: NSDraggingInfo) -> [URL] {
        info.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true])
            as? [URL] ?? []
    }

    override func draggingEntered(_ sender: any NSDraggingInfo) -> NSDragOperation {
        guard !fileURLs(sender).isEmpty else { return super.draggingEntered(sender) }
        onDropOver?(pagePoint(fromWindow: sender.draggingLocation))
        return .copy
    }

    override func draggingUpdated(_ sender: any NSDraggingInfo) -> NSDragOperation {
        guard !fileURLs(sender).isEmpty else { return super.draggingUpdated(sender) }
        onDropOver?(pagePoint(fromWindow: sender.draggingLocation))
        return .copy
    }

    override func draggingExited(_ sender: (any NSDraggingInfo)?) {
        onDropOver?(nil)
        super.draggingExited(sender)
    }

    override func performDragOperation(_ sender: any NSDraggingInfo) -> Bool {
        let urls = fileURLs(sender)
        guard !urls.isEmpty else { return super.performDragOperation(sender) }
        onDropOver?(nil)
        onDropFiles?(urls, pagePoint(fromWindow: sender.draggingLocation))
        return true
    }

    /// Does what System Settings › Desktop & Dock says a title bar double-click does.
    private func titleBarDoubleClick() {
        switch UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") {
        case "Minimize": window?.performMiniaturize(nil)
        case "None": break
        default: window?.performZoom(nil)
        }
    }
}

/// Why a call from the page couldn't be done, as the page is told.
struct Problem: Error {
    let message: String

    init(_ message: String) { self.message = message }
}

/// A call's `args` as it needs them, else `problem` for the page.
func arg<T>(_ args: Any?, _ problem: String) throws(Problem) -> T {
    guard let value = args as? T else { throw Problem(problem) }
    return value
}
