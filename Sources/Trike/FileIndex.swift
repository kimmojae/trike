import Foundation

/// Every file of a folder by its path inside it, for ⌘P. In a repo git lists them, so ignored
/// files stay out as they do in editors; elsewhere the folder is walked, skipping folders of
/// dependencies and build output.
enum FileIndex {
    private static let skipped: Set<String> = [
        ".git", "node_modules", "build", "dist", ".build", "DerivedData", ".next", ".nuxt", ".venv", "venv",
        "__pycache__", "Pods", "target", ".cache", "coverage", ".turbo",
    ]
    private static let maxDepth = 12
    private static let maxFiles = 50_000

    static func files(in folder: String) -> [String] {
        let root = URL(filePath: folder, directoryHint: .isDirectory)
        if let files = Git.files(in: root) { return Array(files.prefix(maxFiles)) }

        guard let walker = FileManager.default.enumerator(at: root, includingPropertiesForKeys: [.isDirectoryKey])
        else { return [] }
        var files: [String] = []
        let prefix = root.standardizedFileURL.path.count + 1
        while let url = walker.nextObject() as? URL, files.count < maxFiles {
            let isDir = (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) ?? false
            if isDir {
                if skipped.contains(url.lastPathComponent) || walker.level >= maxDepth { walker.skipDescendants() }
            } else if url.lastPathComponent != ".DS_Store" {
                files.append(String(url.standardizedFileURL.path.dropFirst(prefix)))
            }
        }
        return files
    }
}
