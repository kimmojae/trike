import AppKit

/// Native views laid over the page (the browser's web views, Quick Look) sit where the page
/// leaves room for them, a rect the page measures from its top left.
extension NSView {
    /// `rect` in page coordinates as a frame in this view, which may count from the bottom.
    func frame(fromPage rect: CGRect) -> CGRect {
        CGRect(x: rect.minX, y: isFlipped ? rect.minY : bounds.height - rect.maxY, width: rect.width, height: rect.height)
    }
}

extension CGRect {
    /// The `{x, y, width, height}` the page sends, or nil when it sent none.
    init?(page: Any?) {
        guard let r = page as? [String: Double] else { return nil }
        self.init(x: r["x"] ?? 0, y: r["y"] ?? 0, width: r["width"] ?? 0, height: r["height"] ?? 0)
    }
}
