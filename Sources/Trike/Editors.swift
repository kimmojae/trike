import AppKit

/// The code editors installed on this Mac, for the "Open in" button, and how to open a file
/// in any app. Code editors are found as herdr-mods' code-explorer finds them; VS Code forks
/// and JetBrains IDEs open a file in its repo's window through their command-line tool.
/// Opening with an editor makes it the default.
@MainActor
enum Editors {
    struct Editor {
        enum Kind { case vscode, jetbrains, app }
        let id: String
        let name: String
        let url: URL
        let kind: Kind
        /// The editor's own command-line tool, for VS Code forks and JetBrains IDEs.
        let cli: String?

        var json: [String: Any] { ["id": id, "name": name, "path": url.path] }
    }

    /// Shown first, in this order (by bundle id or, where that isn't fixed, name).
    private static let first = [
        "com.todesktop.230313mzl4w4u92", // Cursor
        "com.microsoft.VSCode",
        "com.microsoft.VSCodeInsiders",
        "Antigravity",
        "com.exafunction.windsurf",
        "dev.zed.Zed",
    ]
    private static let others: Set = ["dev.zed.Zed", "com.sublimetext.4", "com.sublimetext.3", "com.panic.Nova", "com.barebones.bbedit"]
    /// JetBrains apps that aren't code editors.
    private static let notEditors: Set = ["com.jetbrains.toolbox", "com.jetbrains.datagrip", "com.jetbrains.gateway"]
    private static let defaultKey = "editor"

    private(set) static var all: [Editor] = find()

    static func refresh() { all = find() }

    /// Picked in Settings: the editor the Open in button uses.
    static func prefer(_ id: String) {
        UserDefaults.standard.set(id, forKey: defaultKey)
    }

    /// The one the user opened with last while it is installed, else the first.
    static var preferred: Editor? {
        let chosen = UserDefaults.standard.string(forKey: defaultKey)
        return all.first { $0.id == chosen } ?? all.first
    }

    /// The apps that can open `path`, as Finder's Open With lists them, less Trike. For a
    /// folder, the code editors.
    static func apps(for path: String) -> [URL] {
        var isDir: ObjCBool = false
        FileManager.default.fileExists(atPath: path, isDirectory: &isDir)
        if isDir.boolValue { return all.map(\.url) }
        let me = Bundle.main.bundleURL.path
        return NSWorkspace.shared.urlsForApplications(toOpen: URL(filePath: path))
            .filter { $0.path != me }
            .sorted { FileManager.default.displayName(atPath: $0.path).localizedStandardCompare(FileManager.default.displayName(atPath: $1.path)) == .orderedAscending }
    }

    /// Opens `path` with the app at `app`, a code editor making itself the default.
    static func open(_ path: String, with app: URL) {
        if let editor = all.first(where: { $0.url.path == app.path }) {
            open(path, in: editor)
        } else {
            NSWorkspace.shared.open([URL(filePath: path)], withApplicationAt: app, configuration: NSWorkspace.OpenConfiguration())
        }
    }

    /// Opens `path` (a file or folder) in `editor`, the preferred one by default. VS Code forks
    /// and JetBrains IDEs get the repo's folder too, so the file opens in that repo's window.
    static func open(_ path: String, in editor: Editor? = nil) {
        guard let editor = editor ?? preferred else { return }
        UserDefaults.standard.set(editor.id, forKey: defaultKey)
        var isDir: ObjCBool = false
        FileManager.default.fileExists(atPath: path, isDirectory: &isDir)
        if let cli = editor.cli, editor.kind != .app, FileManager.default.isExecutableFile(atPath: cli) {
            let folder = isDir.boolValue ? path : (Git.top(of: URL(filePath: path).deletingLastPathComponent()) ?? URL(filePath: path).deletingLastPathComponent().path)
            run(cli, isDir.boolValue ? [path] : [folder, path])
        } else {
            NSWorkspace.shared.open([URL(filePath: path)], withApplicationAt: editor.url, configuration: NSWorkspace.OpenConfiguration())
        }
    }

    private static func run(_ tool: String, _ args: [String]) {
        let process = Process()
        process.executableURL = URL(filePath: tool)
        process.arguments = args
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        try? process.run()
    }

    private static func find() -> [Editor] {
        let home = NSHomeDirectory()
        var seen = Set<String>()
        var found: [Editor] = []
        for dir in ["/Applications", home + "/Applications", home + "/Applications/JetBrains Toolbox"] {
            let names = (try? FileManager.default.contentsOfDirectory(atPath: dir)) ?? []
            for name in names where name.hasSuffix(".app") {
                if let editor = editor(at: URL(filePath: dir).appending(path: name)), seen.insert(editor.id).inserted {
                    found.append(editor)
                }
            }
        }
        func rank(_ e: Editor) -> Int { first.firstIndex { $0 == e.id || $0 == e.name } ?? first.count }
        return found.sorted { rank($0) != rank($1) ? rank($0) < rank($1) : $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    private static func editor(at url: URL) -> Editor? {
        guard let bundle = Bundle(url: url), let id = bundle.bundleIdentifier else { return nil }
        let name = FileManager.default.displayName(atPath: url.path).replacingOccurrences(of: ".app", with: "")
        // VS Code forks name their command-line tool in product.json.
        let product = url.appending(path: "Contents/Resources/app/product.json")
        if let data = try? Data(contentsOf: product),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let tool = json["applicationName"] as? String {
            let cli = url.appending(path: "Contents/Resources/app/bin/\(tool)").path
            if FileManager.default.isExecutableFile(atPath: cli) {
                return Editor(id: id, name: name, url: url, kind: .vscode, cli: cli)
            }
        }
        if (id.hasPrefix("com.jetbrains.") && !notEditors.contains(id.lowercased())) || id == "com.google.android.studio",
           let executable = bundle.executableURL {
            return Editor(id: id, name: name, url: url, kind: .jetbrains, cli: executable.path)
        }
        return others.contains(id) ? Editor(id: id, name: name, url: url, kind: .app, cli: nil) : nil
    }
}
