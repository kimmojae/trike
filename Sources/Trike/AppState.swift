import Foundation

/// What the window shows: the items opened so far (folders and files) and the one picked.
@MainActor
final class AppState {
    struct Item: Equatable {
        let url: URL
        let isFolder: Bool
        /// The checked-out branch when the folder is in a git repo.
        var branch: String?
    }

    private(set) var items: [Item] = []
    private(set) var selected: URL?
    var onChange: (() -> Void)?

    /// Adds `url` to the open items (once) and picks it.
    func open(_ url: URL) {
        let url = url.standardizedFileURL
        if !items.contains(where: { $0.url == url }) { items.append(Self.item(url)) }
        selected = url
        Recents.add(url)
        onChange?()
    }

    /// Puts the folder of an open file in the file's place, and picks it.
    func showFolder(of path: String) -> URL? {
        guard let index = items.firstIndex(where: { $0.url.path == path }) else { return nil }
        let folder = items[index].url.deletingLastPathComponent()
        if items.contains(where: { $0.url == folder }) {
            items.remove(at: index)
        } else {
            items[index] = Self.item(folder)
            Recents.add(folder)
        }
        selected = folder
        onChange?()
        return folder
    }

    private static func item(_ url: URL) -> Item {
        let isFolder = (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) ?? false
        return Item(url: url, isFolder: isFolder, branch: isFolder ? Git.branch(at: url) : nil)
    }

    /// Takes an item out of the list; the one beside it is picked if it was.
    func close(_ path: String) {
        guard let index = items.firstIndex(where: { $0.url.path == path }) else { return }
        let wasSelected = items[index].url == selected
        items.remove(at: index)
        if wasSelected { selected = items.indices.contains(index) ? items[index].url : items.last?.url }
        onChange?()
    }

    func select(_ path: String) {
        guard let item = items.first(where: { $0.url.path == path }) else { return }
        selected = item.url
        onChange?()
    }

    /// Reads the branches again, for when the user switched one in the terminal.
    func refreshBranches() {
        let next = items.map { item in
            var item = item
            if item.isFolder { item.branch = Git.branch(at: item.url) }
            return item
        }
        guard next != items else { return }
        items = next
        onChange?()
    }

    /// The shape the web page reads (`State` in web/src/bridge.ts).
    func snapshot(theme: RexTheme?) -> [String: Any] {
        [
            "items": items.map { item in
                [
                    "path": item.url.path,
                    "kind": item.isFolder ? "folder" : "file",
                    "branch": item.branch ?? NSNull(),
                ] as [String: Any]
            },
            "selected": selected?.path ?? NSNull(),
            "recents": Recents.list().map { url in
                let isFolder = (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) ?? false
                return ["path": url.path, "kind": isFolder ? "folder" : "file"]
            },
            "home": NSHomeDirectory(),
            "editors": Editors.all.map(\.json),
            "editor": Editors.preferred?.id ?? NSNull(),
            "theme": theme?.json ?? NSNull(),
            "codeFont": RexThemes.terminalFont() ?? NSNull(),
        ]
    }
}

/// Files and folders opened lately, newest first, kept in the app's defaults the way editors
/// keep theirs. The start page lists them.
enum Recents {
    private static let key = "recents"
    private static let limit = 30

    static func add(_ url: URL) {
        let paths = UserDefaults.standard.stringArray(forKey: key) ?? []
        UserDefaults.standard.set(Array(([url.path] + paths.filter { $0 != url.path }).prefix(limit)), forKey: key)
    }

    /// The ones that still exist.
    static func list() -> [URL] {
        (UserDefaults.standard.stringArray(forKey: key) ?? [])
            .filter { FileManager.default.fileExists(atPath: $0) }
            .map { URL(filePath: $0) }
    }
}
