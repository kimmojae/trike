import AppKit

import WebKit

/// Native views laid over the page (the browser's web views, Quick Look) sit where the page
/// leaves room for them, a rect the page measures from its top left in its own pixels, which
/// the page's zoom makes larger or smaller than points.
extension NSView {
    /// How many points one of the page's pixels takes.
    var pageScale: CGFloat { (self as? WKWebView)?.pageZoom ?? 1 }

    /// A point in this view's window as a point in the page.
    func pagePoint(fromWindow point: CGPoint) -> CGPoint {
        let p = convert(point, from: nil)
        let s = pageScale
        return CGPoint(x: p.x / s, y: (isFlipped ? p.y : bounds.height - p.y) / s)
    }

    /// `rect` in page coordinates as a frame in this view, which may count from the bottom.
    func frame(fromPage page: CGRect) -> CGRect {
        let s = pageScale
        let rect = CGRect(x: page.minX * s, y: page.minY * s, width: page.width * s, height: page.height * s)
        return CGRect(x: rect.minX, y: isFlipped ? rect.minY : bounds.height - rect.maxY, width: rect.width, height: rect.height)
    }

    /// Lays `view` over this page at `rect` (page coordinates), as a sibling in the view holding
    /// the page rather than inside it: a web view inside another hands it the keys it doesn't
    /// use, and the outer one hands them back to the window, round and round.
    func overlay(_ view: NSView, at rect: CGRect) {
        guard let holder = superview else { return }
        if view.superview !== holder { holder.addSubview(view, positioned: .above, relativeTo: self) }
        view.frame = convert(frame(fromPage: rect), to: holder)
    }
}

extension CGRect {
    /// The `{x, y, width, height}` the page sends, or nil when it sent none.
    init?(page: Any?) {
        guard let r = page as? [String: Double] else { return nil }
        self.init(x: r["x"] ?? 0, y: r["y"] ?? 0, width: r["width"] ?? 0, height: r["height"] ?? 0)
    }
}
