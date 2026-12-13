import Foundation

/// What the tree does to files and folders, as Finder does: make one, rename it, copy it, put it
/// in the Trash. Each answers with the new path, or why it couldn't.
enum FileOps {
    enum Result {
        case done(String)
        case failed(String)
    }

    /// A new empty file, or folder, called `name` in `folder`.
    static func create(in folder: String, name: String, directory: Bool) -> Result {
        if let problem = check(name) { return .failed(problem) }
        let url = URL(filePath: folder).appending(path: name, directoryHint: directory ? .isDirectory : .notDirectory)
        if FileManager.default.fileExists(atPath: url.path) { return .failed("“\(name)” already exists.") }
        do {
            if directory {
                try FileManager.default.createDirectory(at: url, withIntermediateDirectories: false)
            } else {
                try Data().write(to: url, options: .withoutOverwriting)
            }
            return .done(url.path)
        } catch {
            return .failed(error.localizedDescription)
        }
    }

    /// `path` called `name`, in the same folder.
    static func rename(_ path: String, to name: String) -> Result {
        if let problem = check(name) { return .failed(problem) }
        let from = URL(filePath: path)
        let to = from.deletingLastPathComponent().appending(path: name)
        if to.path == from.path { return .done(path) }
        // A change of case alone is the same file on a case-insensitive disk.
        if FileManager.default.fileExists(atPath: to.path), to.path.lowercased() != from.path.lowercased() {
            return .failed("“\(name)” already exists.")
        }
        do {
            try FileManager.default.moveItem(at: from, to: to)
            return .done(to.path)
        } catch {
            return .failed(error.localizedDescription)
        }
    }

    struct Problem: Error {
        let message: String
    }

    /// `paths` moved (or copied) into `folder`, each keeping its name; the new paths. Stops at the
    /// first that can't go: one already there by that name, or a folder put inside itself.
    static func transfer(_ paths: [String], into folder: String, copy: Bool) -> Swift.Result<[String], Problem> {
        let target = URL(filePath: folder)
        var done: [String] = []
        for path in paths {
            let from = URL(filePath: path)
            let to = target.appending(path: from.lastPathComponent)
            if to.path == from.path { continue }
            if folder == path || folder.hasPrefix(path + "/") {
                return .failure(Problem(message: "“\(from.lastPathComponent)” can’t go inside itself."))
            }
            if FileManager.default.fileExists(atPath: to.path) {
                return .failure(Problem(message: "“\(from.lastPathComponent)” already exists in “\(target.lastPathComponent)”."))
            }
            do {
                if copy { try FileManager.default.copyItem(at: from, to: to) } else { try FileManager.default.moveItem(at: from, to: to) }
                done.append(to.path)
            } catch {
                return .failure(Problem(message: error.localizedDescription))
            }
        }
        return .success(done)
    }

    /// A copy of `path` beside it, named as Finder names one: “name copy.ext”, “name copy 2.ext”.
    static func duplicate(_ path: String) -> Result {
        let url = URL(filePath: path)
        let ext = url.pathExtension
        let base = url.deletingPathExtension().lastPathComponent
        for n in 1... {
            let name = (n == 1 ? "\(base) copy" : "\(base) copy \(n)") + (ext.isEmpty ? "" : ".\(ext)")
            let copy = url.deletingLastPathComponent().appending(path: name)
            if FileManager.default.fileExists(atPath: copy.path) { continue }
            do {
                try FileManager.default.copyItem(at: url, to: copy)
                return .done(copy.path)
            } catch {
                return .failed(error.localizedDescription)
            }
        }
        return .failed("No name left for a copy.")
    }

    /// `path` moved to the Trash, from where it can be put back.
    static func trash(_ path: String) -> Result {
        do {
            try FileManager.default.trashItem(at: URL(filePath: path), resultingItemURL: nil)
            return .done(path)
        } catch {
            return .failed(error.localizedDescription)
        }
    }

    private static func check(_ name: String) -> String? {
        if name.isEmpty || name == "." || name == ".." { return "That name can’t be used." }
        if name.contains("/") || name.contains(":") { return "A name can’t contain “/” or “:”." }
        return nil
    }

    static func json(_ result: Result) -> (Any?, String?) {
        switch result {
        case .done(let path): return (path, nil)
        case .failed(let problem): return (nil, problem)
        }
    }
}
