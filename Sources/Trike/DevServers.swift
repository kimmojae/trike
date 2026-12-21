import Foundation

/// Dev servers running in a folder, wherever they were started: the TCP ports being listened
/// on by programs whose working folder is inside it, found with `lsof` and `ps`, and the ports
/// of Docker containers Compose started from it.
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

    /// What listens for Docker's containers on the Mac: their ports are its, so its working
    /// folder says nothing, and Docker is asked instead.
    private static let containerHosts = ["OrbStack", "com.docker", "Docker", "vpnkit", "limactl", "colima"]

    static func ports(in folder: String) -> [Port] {
        // Listening ports by process: "p<pid>" and "c<command>" lines, then "n<address>:<port>" lines.
        var ports: [Int: Set<Int>] = [:]
        var pid = 0
        var containers = false
        for line in run("/usr/sbin/lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fpcn"]).split(separator: "\n") {
            if line.hasPrefix("p") { pid = Int(line.dropFirst()) ?? 0 }
            if line.hasPrefix("c"), containerHosts.contains(where: line.dropFirst().hasPrefix) { containers = true }
            if line.hasPrefix("n"), let port = line.split(separator: ":").last.flatMap({ Int($0) }) {
                ports[pid, default: []].insert(port)
            }
        }
        let found = programs(in: folder, ports) + (containers ? composed(in: folder) : [])
        var seen = Set<Int>()
        return found.filter { seen.insert($0.port).inserted }.sorted { $0.port < $1.port }
    }

    /// The ports of the programs, of those listening, whose working folder is inside `folder`.
    private static func programs(in folder: String, _ ports: [Int: Set<Int>]) -> [Port] {
        guard !ports.isEmpty else { return [] }
        var pid = 0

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

        return inside.flatMap { pid in (ports[pid] ?? []).map { Port(port: $0, name: names[pid] ?? "") } }
    }

    /// The Mac's ports of the containers Compose started from inside `folder`, each named by its
    /// service. Asked only once something that runs containers listens, so a stopped Docker
    /// isn't woken.
    private static func composed(in folder: String) -> [Port] {
        let home = FileManager.default.homeDirectoryForCurrentUser.path
        let candidates = ["/usr/local/bin/docker", "/opt/homebrew/bin/docker", home + "/.orbstack/bin/docker",
                          "/Applications/Docker.app/Contents/Resources/bin/docker"]
        guard let docker = candidates.first(where: FileManager.default.isExecutableFile) else { return [] }
        let format = #"{{.Label "com.docker.compose.project.working_dir"}}\t{{.Label "com.docker.compose.service"}}\t{{.Ports}}"#
        return run(docker, ["ps", "--format", format]).split(separator: "\n").flatMap { line -> [Port] in
            let fields = line.split(separator: "\t", omittingEmptySubsequences: false).map(String.init)
            guard fields.count == 3, fields[0] == folder || fields[0].hasPrefix(folder + "/") else { return [] }
            // "127.0.0.1:8088->8080/tcp, [::]:8088->8080/tcp": the Mac's port is before the arrow.
            return fields[2].split(separator: ",").compactMap { mapping in
                guard mapping.hasSuffix("/tcp"), let from = mapping.split(separator: "->").first, mapping.contains("->"),
                      let port = from.split(separator: ":").last.flatMap({ Int($0) }) else { return nil }
                return Port(port: port, name: fields[1])
            }
        }
    }

    /// What `path` printed, whatever its exit status: lsof fails when it finds nothing.
    private static func run(_ path: String, _ args: [String]) -> String {
        Tool.run(path, args).flatMap { String(data: $0.data, encoding: .utf8) } ?? ""
    }
}
