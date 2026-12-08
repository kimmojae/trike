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
        // Page coordinates start at the top left.
        let point = CGPoint(x: p.x, y: isFlipped ? p.y : bounds.height - p.y)
        guard drag.contains(where: { $0.contains(point) }), !holes.contains(where: { $0.contains(point) }) else {
            return super.mouseDown(with: event)
        }
        if event.clickCount == 2 {
            titleBarDoubleClick()
        } else {
            window?.performDrag(with: event)
        }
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
