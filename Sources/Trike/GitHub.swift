import Foundation

/// A repo's page on GitHub, from its origin remote, for the header's GitHub button.
enum GitHub {
    /// The page of the branch checked out when it has been pushed, else the repo's; nil when the
    /// repo has no origin remote on a web host.
    static func page(at dir: URL) -> URL? {
        guard let repo = repoURL(at: dir) else { return nil }
        // The branch's name on the remote, from its upstream: origin/feat/x is feat/x.
        guard let upstream = git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"], in: dir),
              let slash = upstream.firstIndex(of: "/") else { return repo }
        return repo.appending(path: "tree").appending(path: String(upstream[upstream.index(after: slash)...]))
    }

    /// The origin remote as a web address: git@github.com:o/r.git, ssh://git@github.com/o/r and
    /// https://github.com/o/r.git are all https://github.com/o/r.
    static func repoURL(at dir: URL) -> URL? {
        guard var remote = git(["remote", "get-url", "origin"], in: dir) else { return nil }
        if remote.hasSuffix(".git") { remote.removeLast(4) }
        if let url = URL(string: remote), let host = url.host(), let scheme = url.scheme, ["https", "http", "ssh", "git"].contains(scheme) {
            return URL(string: "https://\(scheme == "ssh" ? sshHost(host) : host)\(url.path())")
        }
        // scp-like: user@host:owner/repo
        guard let at = remote.firstIndex(of: "@"), let colon = remote.firstIndex(of: ":"), at < colon else { return nil }
        let host = sshHost(String(remote[remote.index(after: at)..<colon]))
        return URL(string: "https://\(host)/\(remote[remote.index(after: colon)...])")
    }

    /// The host an SSH name stands for in ~/.ssh/config, as a second GitHub account's
    /// github.com-work stands for github.com.
    private static func sshHost(_ name: String) -> String {
        guard let data = run("/usr/bin/ssh", ["-G", name], in: URL(filePath: NSHomeDirectory())) else { return name }
        let line = String(decoding: data, as: UTF8.self).split(separator: "\n").first { $0.hasPrefix("hostname ") }
        return line.map { String($0.dropFirst("hostname ".count)) } ?? name
    }

    private static func git(_ args: [String], in dir: URL) -> String? {
        run("/usr/bin/git", ["-C", dir.path] + args, in: dir)
            .map { String(decoding: $0, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines) }
            .flatMap { $0.isEmpty ? nil : $0 }
    }

    private static func run(_ tool: String, _ args: [String], in dir: URL) -> Data? {
        let process = Process()
        process.executableURL = URL(filePath: tool)
        process.arguments = args
        process.currentDirectoryURL = dir
        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = FileHandle.nullDevice
        guard (try? process.run()) != nil else { return nil }
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        return process.terminationStatus == 0 ? data : nil
    }
}
