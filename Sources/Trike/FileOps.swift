import Foundation

/// What the tree does to files and folders, as Finder does: make one, rename it, copy it, put it
/// in the Trash. Each answers with the new path, or throws why it couldn't.
enum FileOps {
    /// A new empty file, or folder, called `name` in `folder`.
    static func create(in folder: String, name: String, directory: Bool) throws(Problem) -> String {
        try check(name)
        let url = URL(filePath: folder).appending(path: name, directoryHint: directory ? .isDirectory : .notDirectory)
        if FileManager.default.fileExists(atPath: url.path) { throw Problem("“\(name)” already exists.") }
        do {
            if directory {
                try FileManager.default.createDirectory(at: url, withIntermediateDirectories: false)
            } else {
                try Data().write(to: url, options: .withoutOverwriting)
            }
            return url.path
        } catch {
            throw Problem(error.localizedDescription)
        }
    }

    /// `path` called `name`, in the same folder.
    static func rename(_ path: String, to name: String) throws(Problem) -> String {
        try check(name)
        let from = URL(filePath: path)
        let to = from.deletingLastPathComponent().appending(path: name)
        if to.path == from.path { return path }
        // A change of case alone is the same file on a case-insensitive disk.
        if FileManager.default.fileExists(atPath: to.path), to.path.lowercased() != from.path.lowercased() {
            throw Problem("“\(name)” already exists.")
        }
        do {
            try FileManager.default.moveItem(at: from, to: to)
            return to.path
        } catch {
            throw Problem(error.localizedDescription)
        }
    }

    /// `paths` moved (or copied) into `folder`, each keeping its name; the new paths. Stops at the
    /// first that can't go: one already there by that name, or a folder put inside itself.
    static func transfer(_ paths: [String], into folder: String, copy: Bool) throws(Problem) -> [String] {
        let target = URL(filePath: folder)
        var done: [String] = []
        for path in paths {
            let from = URL(filePath: path)
            let to = target.appending(path: from.lastPathComponent)
            if to.path == from.path { continue }
            if folder == path || folder.hasPrefix(path + "/") {
                throw Problem("“\(from.lastPathComponent)” can’t go inside itself.")
            }
            if FileManager.default.fileExists(atPath: to.path) {
                throw Problem("“\(from.lastPathComponent)” already exists in “\(target.lastPathComponent)”.")
            }
            do {
                if copy { try FileManager.default.copyItem(at: from, to: to) } else { try FileManager.default.moveItem(at: from, to: to) }
                done.append(to.path)
            } catch {
                throw Problem(error.localizedDescription)
            }
        }
        return done
    }

    /// A copy of `path` beside it, named as Finder names one: “name copy.ext”, “name copy 2.ext”.
    static func duplicate(_ path: String) throws(Problem) -> String {
        let url = URL(filePath: path)
        let ext = url.pathExtension
        let base = url.deletingPathExtension().lastPathComponent
        for n in 1... {
            let name = (n == 1 ? "\(base) copy" : "\(base) copy \(n)") + (ext.isEmpty ? "" : ".\(ext)")
            let copy = url.deletingLastPathComponent().appending(path: name)
            if FileManager.default.fileExists(atPath: copy.path) { continue }
            do {
                try FileManager.default.copyItem(at: url, to: copy)
                return copy.path
            } catch {
                throw Problem(error.localizedDescription)
            }
        }
        throw Problem("No name left for a copy.")
    }

    /// `path` moved to the Trash, from where it can be put back.
    @MainActor static func trash(_ path: String) throws(Problem) -> String {
        do {
            var inTrash: NSURL?
            try FileManager.default.trashItem(at: URL(filePath: path), resultingItemURL: &inTrash)
            if let inTrash = inTrash as URL? { trashed = (trashed + [(path, inTrash)]).suffix(20) }
            return path
        } catch {
            throw Problem(error.localizedDescription)
        }
    }

    /// What ⌘⌫ put in the Trash lately, latest last, to put back with ⌘Z as Finder does.
    @MainActor private static var trashed: [(from: String, inTrash: URL)] = []

    /// Puts the last thing trashed back where it was; its path, or nil with nothing to put back
    /// (emptied from the Trash since, or its place taken).
    @MainActor static func untrash() throws(Problem) -> String? {
        guard let last = trashed.popLast() else { return nil }
        guard FileManager.default.fileExists(atPath: last.inTrash.path) else { return nil }
        guard !FileManager.default.fileExists(atPath: last.from) else { throw Problem("Something named “\(URL(filePath: last.from).lastPathComponent)” is there now.") }
        do {
            try FileManager.default.moveItem(at: last.inTrash, to: URL(filePath: last.from))
            return last.from
        } catch {
            throw Problem(error.localizedDescription)
        }
    }

    private static func check(_ name: String) throws(Problem) {
        if name.isEmpty || name == "." || name == ".." { throw Problem("That name can’t be used.") }
        if name.contains("/") || name.contains(":") { throw Problem("A name can’t contain “/” or “:”.") }
    }
}
