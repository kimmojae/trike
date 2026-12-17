import Foundation

/// Runs a command-line tool (git, lsof, rex, an editor's), its arguments passed as they are,
/// never through a shell.
enum Tool {
    struct Output {
        let status: Int32
        let data: Data
    }

    /// Runs `tool` and waits for it: its exit status and what it printed, or with `errors` what
    /// it printed as errors instead; the other is dropped. Nil when it couldn't start.
    static func run(_ tool: String, _ args: [String], in dir: URL? = nil, errors: Bool = false) -> Output? {
        let process = Process()
        process.executableURL = URL(filePath: tool)
        process.arguments = args
        if let dir { process.currentDirectoryURL = dir }
        let pipe = Pipe()
        process.standardOutput = errors ? FileHandle.nullDevice : pipe
        process.standardError = errors ? pipe : FileHandle.nullDevice
        guard (try? process.run()) != nil else { return nil }
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        return Output(status: process.terminationStatus, data: data)
    }

    /// Starts `tool` and leaves it running, as an editor opening a file.
    static func launch(_ tool: String, _ args: [String]) {
        let process = Process()
        process.executableURL = URL(filePath: tool)
        process.arguments = args
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        try? process.run()
    }
}
