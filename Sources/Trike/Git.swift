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

    private static func run(_ args: [String], in dir: URL, trim: Bool = true) -> String? {
        let process = Process()
        process.executableURL = URL(filePath: "/usr/bin/git")
        process.arguments = ["-C", dir.path] + args
        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = FileHandle.nullDevice
        guard (try? process.run()) != nil else { return nil }
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        guard process.terminationStatus == 0, let text = String(data: data, encoding: .utf8) else { return nil }
        let result = trim ? text.trimmingCharacters(in: .whitespacesAndNewlines) : text
        return result.isEmpty ? nil : result
    }
}
