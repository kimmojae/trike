import Foundation

/// What the window shows: the items opened so far and the one picked.
@MainActor
final class AppState {
    private(set) var items: [URL] = []
    private(set) var selected: URL?
    var onChange: (() -> Void)?

    /// Adds `url` to the open items (once) and picks it.
    func open(_ url: URL) {
        let url = url.standardizedFileURL
        if !items.contains(url) { items.append(url) }
        selected = url
        onChange?()
    }

    func select(_ path: String) {
        guard let url = items.first(where: { $0.path == path }) else { return }
        selected = url
        onChange?()
    }

    /// The shape the web page reads (`State` in web/src/bridge.ts).
    func snapshot(theme: RexTheme?) -> [String: Any] {
        [
            "items": items.map(\.path),
            "selected": selected?.path ?? NSNull(),
            "theme": theme?.json ?? NSNull(),
            "codeFont": RexThemes.terminalFont() ?? NSNull(),
        ]
    }
}
