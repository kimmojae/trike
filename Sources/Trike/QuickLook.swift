import AppKit
import Quartz

/// Files the page can't show itself (PDF, Excel, Word, Keynote, video and so on), shown as
/// Finder's Quick Look shows them: a native preview laid over the card where the page leaves
/// room for it, as the browser's web views are.
@MainActor
final class QuickLook {
    private weak var host: NSView?
    private var view: QLPreviewView?

    init(host: NSView) {
        self.host = host
    }

    /// Shows `path` in `rect` (page coordinates).
    func show(path: String, rect: CGRect) {
        guard let host else { return }
        let view = self.view ?? make(in: host)
        let y = host.isFlipped ? rect.minY : host.bounds.height - rect.maxY
        view.frame = CGRect(x: rect.minX, y: y, width: rect.width, height: rect.height)
        if (view.previewItem as? NSURL)?.path != path { view.previewItem = URL(filePath: path) as NSURL }
        view.isHidden = false
    }

    /// Shows the file again, changed on disk.
    func reload() {
        view?.refreshPreviewItem()
    }

    func hide() {
        view?.isHidden = true
        view?.previewItem = nil
    }

    private func make(in host: NSView) -> QLPreviewView {
        let view = QLPreviewView(frame: .zero, style: .normal)!
        view.autostarts = true
        view.shouldCloseWithWindow = false
        host.addSubview(view)
        self.view = view
        return view
    }
}
