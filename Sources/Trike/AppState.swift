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
    /// A path inside an open folder to show in its tree: the folder, the path, whether the
    /// path is a folder.
    var onReveal: ((_ root: String, _ path: String, _ isFolder: Bool) -> Void)?

    /// The items open when Trike last quit, again, less those gone since.
    init() {
        let defaults = UserDefaults.standard
        items = (defaults.stringArray(forKey: Self.openKey) ?? [])
            .filter { FileManager.default.fileExists(atPath: $0) }
            .map { Self.item(URL(filePath: $0)) }
        selected = defaults.string(forKey: Self.selectedKey).map { URL(filePath: $0) }.flatMap { url in
            items.contains { $0.url == url } ? url : nil
        } ?? items.first?.url
    }

    private static let openKey = "openItems"
    private static let selectedKey = "selectedItem"

    /// Keeps what is open for the next launch, then tells the window.
    private func changed() {
        UserDefaults.standard.set(items.map(\.url.path), forKey: Self.openKey)
        UserDefaults.standard.set(selected?.path, forKey: Self.selectedKey)
        onChange?()
    }

    /// Opens `url` as VS Code and Cursor do: a file or folder opens as it is, and anything
    /// inside a folder already open picks that folder and is shown in its tree rather than
    /// opened again.
    func open(_ url: URL) {
        let url = Self.normalized(url)
        let isFolder = url.isFolder
        if let folder = items.first(where: { $0.isFolder && url.path.hasPrefix($0.url.path + "/") }) {
            selected = folder.url
            changed()
            onReveal?(folder.url.path, url.path, isFolder)
            return
        }
        if !items.contains(where: { $0.url == url }) {
            // Files of a folder opened on their own before are in its tree now.
            if isFolder, let first = items.firstIndex(where: { !$0.isFolder && $0.url.path.hasPrefix(url.path + "/") }) {
                items.removeAll { !$0.isFolder && $0.url.path.hasPrefix(url.path + "/") }
                items.insert(Self.item(url), at: min(first, items.count))
            } else {
                items.append(Self.item(url))
            }
        }
        selected = url
        Recents.add(url)
        changed()
    }

    /// One URL for one file or folder however it arrives: `open -b` hands a folder over with a
    /// trailing slash, and a path may run through a symbolic link (/tmp is /private/tmp).
    private static func normalized(_ url: URL) -> URL {
        var path = url.resolvingSymlinksInPath().standardizedFileURL.path
        while path.count > 1 && path.hasSuffix("/") { path.removeLast() }
        return URL(filePath: path)
    }

    private static func item(_ url: URL) -> Item {
        let isFolder = url.isFolder
        return Item(url: url, isFolder: isFolder, branch: isFolder ? Git.branch(at: url) : nil)
    }

    /// Takes an item out of the list; the one beside it is picked if it was.
    /// The one beside it in its space, that is: the sidebar stays on the space, empty if that was
    /// its last item.
    func close(_ path: String) {
        guard let index = items.firstIndex(where: { $0.url.path == path }) else { return }
        let wasSelected = items[index].url == selected
        let space = Spaces.index(of: path)
        items.remove(at: index)
        if wasSelected {
            let after = items[index...].first { Spaces.index(of: $0.url.path) == space }
            let before = items[..<index].last { Spaces.index(of: $0.url.path) == space }
            selected = (after ?? before)?.url
        }
        changed()
    }

    /// Moves an item to `index` in the list, as it was before the move: dragged into place.
    func move(_ path: String, to index: Int) {
        guard let from = items.firstIndex(where: { $0.url.path == path }) else { return }
        let to = min(max(index, 0), items.count)
        guard to != from && to != from + 1 else { return }
        let item = items.remove(at: from)
        items.insert(item, at: to > from ? to - 1 : to)
        changed()
    }

    func select(_ path: String) {
        guard let item = items.first(where: { $0.url.path == path }) else { return }
        selected = item.url
        changed()
    }

    /// Shows the folder `to` in place of the item `from`, a worktree of the same repo picked in
    /// its branch menu; if `to` is open already, that item is picked instead.
    func replace(_ from: String, with to: URL) {
        let to = Self.normalized(to)
        if items.contains(where: { $0.url == to }) {
            selected = to
        } else if let index = items.firstIndex(where: { $0.url.path == from }) {
            items[index] = Self.item(to)
            if selected?.path == from { selected = to }
            Recents.add(to)
        }
        changed()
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
            "recents": Recents.list().map { ["path": $0.path, "kind": $0.isFolder ? "folder" : "file"] },
            "home": NSHomeDirectory(),
            "editors": Editors.all.map(\.json),
            "editor": Editors.preferred?.id ?? NSNull(),
            "theme": theme?.json ?? NSNull(),
            "codeFont": RexThemes.terminalFont() ?? NSNull(),
            "doop": Integrations.doop ?? NSNull(),
            "doopBox": DoopBox.isInstalled,
            "wrap": WordWrap.on,
            "spaces": Spaces.all.map(\.json),
            "defaultSpace": Spaces.fallbackJSON,
        ]
    }
}

/// Spaces, as Arc's: the sidebar shows the open items of one at a time, picked by the dots at its
/// foot or a swipe. Each is named and holds the items inside its folder, such as Work for
/// ~/Dev/Work; the rest are in Default.
enum Spaces {
    struct Space {
        var name: String
        var folder: String
        /// An SF Symbol's name, which the sidebar's foot shows while the space is.
        var icon: String

        var json: [String: Any] { ["name": name, "folder": folder, "icon": icon] }
    }

    private static let key = "spaces"
    static let defaultIcon = "folder"

    static var all: [Space] {
        get {
            (UserDefaults.standard.array(forKey: key) as? [[String: String]] ?? []).compactMap { entry in
                guard let name = entry["name"], let folder = entry["folder"] else { return nil }
                return Space(name: name, folder: folder, icon: entry["icon"] ?? defaultIcon)
            }
        }
        set {
            UserDefaults.standard.set(newValue.map { ["name": $0.name, "folder": $0.folder, "icon": $0.icon] }, forKey: key)
        }
    }

    /// The space of the open items in no other's folder, named Default with Trike's mark until
    /// renamed; nil once removed, when the first space holds them.
    static var fallback: (name: String, icon: String)? {
        get {
            let entry = UserDefaults.standard.dictionary(forKey: "defaultSpace") as? [String: String] ?? [:]
            if entry["removed"] != nil { return nil }
            return (entry["name"] ?? "Default", entry["icon"] ?? "trike")
        }
        set {
            UserDefaults.standard.set(newValue.map { ["name": $0.name, "icon": $0.icon] } ?? ["removed": "1"], forKey: "defaultSpace")
        }
    }

    /// Every space in the sidebar's order: Default first, if there, then the rest.
    /// The place in `names` of the space holding `path`: the one with the deepest folder it is
    /// in, else Default, or the first space once Default is removed. As the sidebar's spaceOf.
    static func index(of path: String) -> Int {
        let offset = fallback == nil ? 0 : 1
        let holding = all.enumerated().filter { path == $0.element.folder || path.hasPrefix($0.element.folder + "/") }
        return holding.max { $0.element.folder.count < $1.element.folder.count }.map { $0.offset + offset } ?? 0
    }

    static var names: [String] { (fallback.map { [$0.name] } ?? []) + all.map(\.name) }

    static var fallbackJSON: Any { fallback.map { ["name": $0.name, "icon": $0.icon] } ?? NSNull() }

    /// Renames space `index`, or Default with no index, or gives it another icon; false when
    /// there is no space `index`.
    static func update(_ index: Int?, name: String? = nil, icon: String? = nil) -> Bool {
        if let index {
            var spaces = all
            guard spaces.indices.contains(index) else { return false }
            if let name { spaces[index].name = name }
            if let icon { spaces[index].icon = icon }
            all = spaces
        } else if let fallback {
            self.fallback = (name ?? fallback.name, icon ?? fallback.icon)
        }
        return true
    }

    /// Removes space `index`, or Default with no index; false when there is no space `index`.
    static func remove(_ index: Int?) -> Bool {
        if let index {
            var spaces = all
            guard spaces.indices.contains(index) else { return false }
            spaces.remove(at: index)
            all = spaces
        } else {
            fallback = nil
        }
        return true
    }
}

/// Long lines of code and diffs go on below rather than off to the right (⌥Z, as VS Code's);
/// only how they show, the file stays as it is.
enum WordWrap {
    static var on: Bool {
        get { UserDefaults.standard.bool(forKey: "wordWrap") }
        set { UserDefaults.standard.set(newValue, forKey: "wordWrap") }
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

    static func remove(_ path: String) {
        let paths = UserDefaults.standard.stringArray(forKey: key) ?? []
        UserDefaults.standard.set(paths.filter { $0 != path }, forKey: key)
    }

    /// The ones that still exist.
    static func list() -> [URL] {
        (UserDefaults.standard.stringArray(forKey: key) ?? [])
            .filter { FileManager.default.fileExists(atPath: $0) }
            .map { URL(filePath: $0) }
    }
}
