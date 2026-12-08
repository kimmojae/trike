import Foundation

/// Dev servers running in a folder, wherever they were started: the TCP ports being listened
/// on by programs whose working folder is inside it, found with `lsof` and `ps`.
enum DevServers {
    /// A port a program listens on, such as a dev server's.
    struct Port: Sendable {
        let port: Int
        /// What runs it: the script's name (vite, astro) or else the program's.
        let name: String

        var json: [String: Any] { ["port": port, "name": name] }
    }

    /// Programs that run a script, so the script names the server better than they do.
    private static let interpreters: Set<String> = ["node", "bun", "deno", "python", "python3", "ruby", "php"]

    static func ports(in folder: String) -> [Port] {
        // Listening ports by process: "p<pid>" lines, then "n<address>:<port>" lines.
        var ports: [Int: Set<Int>] = [:]
        var pid = 0
        for line in run("/usr/sbin/lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fpn"]).split(separator: "\n") {
            if line.hasPrefix("p") { pid = Int(line.dropFirst()) ?? 0 }
            if line.hasPrefix("n"), let port = line.split(separator: ":").last.flatMap({ Int($0) }) {
                ports[pid, default: []].insert(port)
            }
        }
        guard !ports.isEmpty else { return [] }

        // Their working folders, to keep the ones in this folder.
        var inside: [Int] = []
        let pids = ports.keys.map(String.init).joined(separator: ",")
        for line in run("/usr/sbin/lsof", ["-a", "-p", pids, "-d", "cwd", "-Fpn"]).split(separator: "\n") {
            if line.hasPrefix("p") { pid = Int(line.dropFirst()) ?? 0 }
            if line.hasPrefix("n") {
                let cwd = String(line.dropFirst())
                if cwd == folder || cwd.hasPrefix(folder + "/") { inside.append(pid) }
            }
        }
        guard !inside.isEmpty else { return [] }

        // What each runs, from its command line.
        var names: [Int: String] = [:]
        let list = inside.map(String.init).joined(separator: ",")
        for line in run("/bin/ps", ["-o", "pid=,args=", "-p", list]).split(separator: "\n") {
            let words = line.split(separator: " ")
            guard let id = words.first.flatMap({ Int($0) }), words.count > 1 else { continue }
            let program = URL(filePath: String(words[1])).lastPathComponent
            let script = words.count > 2 && interpreters.contains(program) ? URL(filePath: String(words[2])).lastPathComponent : nil
            names[id] = script ?? program
        }

        var seen = Set<Int>()
        return inside.flatMap { pid in (ports[pid] ?? []).map { Port(port: $0, name: names[pid] ?? "") } }
            .filter { seen.insert($0.port).inserted }
            .sorted { $0.port < $1.port }
    }

    private static func run(_ path: String, _ args: [String]) -> String {
        let process = Process()
        process.executableURL = URL(filePath: path)
        process.arguments = args
        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = FileHandle.nullDevice
        guard (try? process.run()) != nil else { return "" }
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        return String(data: data, encoding: .utf8) ?? ""
    }
}
