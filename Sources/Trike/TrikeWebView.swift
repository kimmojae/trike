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

    // MARK: Files dropped on the window

    /// Files and folders dropped anywhere on the window open as items.
    var onDropFiles: (([URL]) -> Void)?
    /// True while files are dragged over the window, so the page can show it takes them.
    var onDropHover: ((Bool) -> Void)?

    private func fileURLs(_ info: NSDraggingInfo) -> [URL] {
        info.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true])
            as? [URL] ?? []
    }

    override func draggingEntered(_ sender: any NSDraggingInfo) -> NSDragOperation {
        guard !fileURLs(sender).isEmpty else { return super.draggingEntered(sender) }
        onDropHover?(true)
        return .copy
    }

    override func draggingUpdated(_ sender: any NSDraggingInfo) -> NSDragOperation {
        fileURLs(sender).isEmpty ? super.draggingUpdated(sender) : .copy
    }

    override func draggingExited(_ sender: (any NSDraggingInfo)?) {
        onDropHover?(false)
        super.draggingExited(sender)
    }

    override func performDragOperation(_ sender: any NSDraggingInfo) -> Bool {
        let urls = fileURLs(sender)
        guard !urls.isEmpty else { return super.performDragOperation(sender) }
        onDropHover?(false)
        onDropFiles?(urls)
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
