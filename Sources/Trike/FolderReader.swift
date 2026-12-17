import Foundation

/// One level of a folder for the file tree: folders first, then files, in Finder's order.
enum FolderReader {
    struct Entry: Sendable {
        let name: String
        let path: String
        let isDir: Bool

        var json: [String: Any] { ["name": name, "path": path, "dir": isDir] }
    }

    private static let hidden: Set<String> = [".git", ".DS_Store"]

    static func list(_ path: String) -> [Entry] {
        let dir = URL(filePath: path, directoryHint: .isDirectory)
        guard let urls = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.isDirectoryKey])
        else { return [] }
        let entries = urls.filter { !hidden.contains($0.lastPathComponent) }.map { url in
            // A link to a folder opens like the folder.
            Entry(name: url.lastPathComponent, path: url.path, isDir: url.resolvingSymlinksInPath().isFolder)
        }
        return entries.sorted {
            $0.isDir != $1.isDir ? $0.isDir : $0.name.localizedStandardCompare($1.name) == .orderedAscending
        }
    }
}

extension URL {
    /// Whether this is a folder; a symbolic link to one is not.
    var isFolder: Bool { (try? resourceValues(forKeys: [.isDirectoryKey]).isDirectory) ?? false }
}

extension FileManager {
    /// Whether `path` is a folder, or a symbolic link to one.
    func isFolder(atPath path: String) -> Bool {
        var isDir: ObjCBool = false
        return fileExists(atPath: path, isDirectory: &isDir) && isDir.boolValue
    }
}
