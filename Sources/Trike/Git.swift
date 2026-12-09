import Foundation

/// What Trike asks git: the branch of a folder and the state of the files in it.
enum Git {
    /// The branch checked out in `dir`, the short commit when detached, or nil outside git.
    static func branch(at dir: URL) -> String? {
        run(["symbolic-ref", "--short", "-q", "HEAD"], in: dir) ?? run(["rev-parse", "--short", "HEAD"], in: dir)
    }

    /// Each changed or ignored path under the repo that holds `dir`, by absolute path:
    /// "modified", "added" (new or untracked), "deleted" or "ignored". Ignored folders are
    /// listed once, for the whole folder.
    static func status(at dir: URL) -> [String: String] {
        guard let top = run(["rev-parse", "--show-toplevel"], in: dir),
              let out = run(["status", "--porcelain=v1", "-z", "--ignored"], in: dir, trim: false) else { return [:] }
        var result: [String: String] = [:]
        var fields = out.split(separator: "\0", omittingEmptySubsequences: true).makeIterator()
        while let field = fields.next(), field.count > 3 {
            let code = field.prefix(2)
            var path = String(field.dropFirst(3))
            if path.hasSuffix("/") { path.removeLast() }
            // A rename is followed by its old path.
            if code.contains("R") || code.contains("C") { _ = fields.next() }
            let state = switch code {
            case "??": "added"
            case "!!": "ignored"
            case _ where code.contains("D"): "deleted"
            case _ where code.contains("A"): "added"
            default: "modified"
            }
            result[top + "/" + path] = state
        }
        return result
    }

    // MARK: Changes against HEAD

    /// One changed file of the working tree against HEAD.
    struct Change: Sendable {
        let path: String
        /// "modified", "added", "deleted" or "renamed".
        let status: String
        let added: Int
        let removed: Int

        var json: [String: Any] { ["path": path, "status": status, "added": added, "removed": removed] }
    }

    /// What changed under `dir` against HEAD: the files, and one patch of all of them with
    /// untracked files as new. Paths in the patch are relative to the repo's top folder.
    struct Changes: Sendable {
        let top: String
        let files: [Change]
        let patch: String

        var json: [String: Any] { ["top": top, "files": files.map(\.json), "patch": patch] }
    }

    /// A repo with no commit yet compares with git's empty tree.
    private static let emptyTree = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
    private static let maxUntracked = 300
    private static let maxUntrackedBytes = 1_000_000

    static func changes(at dir: URL) -> Changes? {
        guard let top = run(["rev-parse", "--show-toplevel"], in: dir) else { return nil }
        let base = run(["rev-parse", "--verify", "-q", "HEAD"], in: dir) ?? emptyTree
        let scope = ["--", "."]

        // Counts and status letters of tracked files; with -z a rename is "R100\0old\0new".
        var counts: [String: (Int, Int)] = [:]
        var fields = (run(["diff", base, "--numstat", "-z", "-M"] + scope, in: dir, trim: false) ?? "")
            .split(separator: "\0", omittingEmptySubsequences: false).makeIterator()
        while let field = fields.next(), !field.isEmpty {
            let parts = field.split(separator: "\t", omittingEmptySubsequences: false)
            guard parts.count == 3 else { continue }
            var path = String(parts[2])
            if path.isEmpty { _ = fields.next(); path = String(fields.next() ?? "") }
            counts[path] = (Int(parts[0]) ?? 0, Int(parts[1]) ?? 0)
        }
        var files: [Change] = []
        fields = (run(["diff", base, "--name-status", "-z", "-M"] + scope, in: dir, trim: false) ?? "")
            .split(separator: "\0", omittingEmptySubsequences: false).makeIterator()
        while let code = fields.next(), let first = fields.next() {
            var path = String(first)
            if code.hasPrefix("R") || code.hasPrefix("C") { path = String(fields.next() ?? "") }
            let status = switch code.first {
            case "A": "added"
            case "D": "deleted"
            case "R": "renamed"
            default: "modified"
            }
            let (added, removed) = counts[path] ?? (0, 0)
            files.append(Change(path: top + "/" + path, status: status, added: added, removed: removed))
        }

        // Untracked files, as git diff shows new files.
        var patch = run(["diff", base, "-M", "--no-color", "--no-ext-diff"] + scope, in: dir, trim: false) ?? ""
        let untracked = (run(["ls-files", "--others", "--exclude-standard", "--full-name", "-z"] + scope, in: dir, trim: false) ?? "")
            .split(separator: "\0").prefix(maxUntracked)
        for path in untracked.map(String.init) {
            let url = URL(filePath: top).appending(path: path)
            let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
            var added = 0
            if size <= maxUntrackedBytes,
               let diff = run(["diff", "--no-index", "--no-color", "--no-ext-diff", "--", "/dev/null", path],
                              in: URL(filePath: top), trim: false, success: [0, 1]) {
                patch += diff
                added = diff.split(separator: "\n").count { $0.hasPrefix("+") && !$0.hasPrefix("+++") }
            }
            files.append(Change(path: top + "/" + path, status: "added", added: added, removed: 0))
        }
        return Changes(top: top, files: files, patch: patch)
    }

    /// The top folder of the repo holding `dir`, or nil outside git.
    static func top(of dir: URL) -> String? {
        run(["rev-parse", "--show-toplevel"], in: dir)
    }

    /// The files under `dir` that git tracks or would (untracked but not ignored), relative
    /// to `dir`, or nil outside git.
    static func files(in dir: URL) -> [String]? {
        run(["ls-files", "--cached", "--others", "--exclude-standard", "-z"], in: dir, trim: false)
            .map { $0.split(separator: "\0").map(String.init) }
    }

    /// The file at `path` as HEAD has it, for showing more lines around a change.
    static func headContents(of path: String) -> String? {
        let url = URL(filePath: path)
        let dir = url.deletingLastPathComponent()
        guard let top = run(["rev-parse", "--show-toplevel"], in: dir), path.hasPrefix(top + "/") else { return nil }
        return run(["show", "HEAD:" + String(path.dropFirst(top.count + 1))], in: dir, trim: false)
    }

    /// The bytes of the file at `path` as HEAD has it, for an image's before in the diff.
    static func headData(of path: String) -> Data? {
        let dir = URL(filePath: path).deletingLastPathComponent()
        guard let top = run(["rev-parse", "--show-toplevel"], in: dir), path.hasPrefix(top + "/") else { return nil }
        return output(["show", "HEAD:" + String(path.dropFirst(top.count + 1))], in: dir)
    }

    private static func run(_ args: [String], in dir: URL, trim: Bool = true, success: Set<Int32> = [0]) -> String? {
        guard let data = output(args, in: dir, success: success), let text = String(data: data, encoding: .utf8) else { return nil }
        let result = trim ? text.trimmingCharacters(in: .whitespacesAndNewlines) : text
        return result.isEmpty ? nil : result
    }

    private static func output(_ args: [String], in dir: URL, success: Set<Int32> = [0]) -> Data? {
        let process = Process()
        process.executableURL = URL(filePath: "/usr/bin/git")
        process.arguments = ["-C", dir.path] + args
        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = FileHandle.nullDevice
        guard (try? process.run()) != nil else { return nil }
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        return success.contains(process.terminationStatus) ? data : nil
    }
}
