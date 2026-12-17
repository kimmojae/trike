import AppKit
import WebKit

/// A web view that drags the window from the regions the page reports (web/src/drag.ts),
/// since WKWebView has no `-webkit-app-region`.
final class TrikeWebView: WKWebView {
    private var drag: [CGRect] = []
    private var holes: [CGRect] = []

    func setDragRegions(_ regions: [String: Any]) {
        func rects(_ key: String) -> [CGRect] {
            (regions[key] as? [[String: Double]] ?? []).map {
                CGRect(x: $0["x"] ?? 0, y: $0["y"] ?? 0, width: $0["width"] ?? 0, height: $0["height"] ?? 0)
            }
        }
        drag = rects("drag")
        holes = rects("holes")
    }

    override func mouseDown(with event: NSEvent) {
        let p = convert(event.locationInWindow, from: nil)
        // Page coordinates start at the top left, in the page's pixels.
        let point = CGPoint(x: p.x / pageScale, y: (isFlipped ? p.y : bounds.height - p.y) / pageScale)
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
        callAsyncJavaScript("window.trike?.emit('swipe', phase)", arguments: ["phase": phase], in: nil, in: .page)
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
