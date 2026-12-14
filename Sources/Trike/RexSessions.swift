import AppKit

/// Rex's side of an item: the terminal working in its folder, brought up in Rex as Rex's
/// "Open in Trike" brings the pane's folder up here. Asks through the `rex` command line tool.
enum RexSessions {
    /// The `rex` tool, where Rex puts it, or nil when Rex isn't installed.
    static var tool: String? {
        let candidates = [
            ProcessInfo.processInfo.environment["REX_BIN"],
            NSHomeDirectory() + "/Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex",
            "/opt/homebrew/bin/rex",
        ]
        return candidates.compactMap { $0 }.first { FileManager.default.isExecutableFile(atPath: $0) }
    }

    /// Finds the terminal working in `folder` (or in a folder inside it; else in a folder it is
    /// inside, the nearest first), focuses it and has Rex show its session. Answers "shown", or
    /// "none" (words, as `rex do` prints a Lua true as null). One script, so the sessions are
    /// asked in one go.
    private static let script = #"""
    local folder = rex.args.folder
    local inside, around, insideLen, aroundLen = nil, nil, -1, -1
    for _, s in ipairs((rex.call("session.list") or {}).sessions or {}) do
      if rex.call("session.attach", { session_id = s.session_id }) then
        local list = rex.call("session.list_blocks", { session_id = s.session_id }) or {}
        for _, b in ipairs(list.blocks or {}) do
          if b.block_id and b.placement == "placed" and b.creator_name == "com.superlogical.terminal" then
            local p = rex.call("block.method", { session_id = s.session_id, block_id = b.block_id, method = "process" })
            -- The shell doesn't report its directory, so take it from the processes.
            local cwd = p and p.foreground and p.foreground.cwd
            for _, a in ipairs(p and p.ancestors or {}) do cwd = cwd or a.cwd end
            local found = { session_id = s.session_id, block_id = b.block_id, window_id = b.window_id }
            if cwd == folder or (cwd and cwd:sub(1, #folder + 1) == folder .. "/") then
              if #cwd > insideLen then inside, insideLen = found, #cwd end
            elseif cwd and folder:sub(1, #cwd + 1) == cwd .. "/" and #cwd > aroundLen then
              around, aroundLen = found, #cwd
            end
          end
        end
        rex.call("session.detach", { session_id = s.session_id })
      end
    end
    local best = inside or around
    if not best then return "none" end
    rex.call("session.attach", { session_id = best.session_id })
    rex.call("session.focus_block", { session_id = best.session_id, block_id = best.block_id })
    -- Rex.app takes actions from elsewhere only with Remote Control on in its Settings.
    local answer = "locked"
    for _, c in ipairs((rex.call("client.list") or {}).clients or {}) do
      if c.info and c.info.kind == "app" then
        local done = rex.call("client.perform", { client_id = c.client_id, action = "session.select",
          args = { session_id = best.session_id, window_id = best.window_id } })
        if done then answer = "shown" end
      end
    end
    return answer
    """#

    /// Brings up the Rex terminal working in `path`'s folder; with none, a new session there.
    /// Nil when it did, else what went wrong.
    static func show(_ path: String) async -> String? {
        guard let tool else { return "Rex isn’t installed." }
        var isDir: ObjCBool = false
        FileManager.default.fileExists(atPath: path, isDirectory: &isDir)
        let folder = isDir.boolValue ? path : URL(filePath: path).deletingLastPathComponent().path
        let args = String(decoding: (try? JSONSerialization.data(withJSONObject: ["folder": folder])) ?? Data(), as: UTF8.self)
        let problem: String? = await Task.detached {
            var answer = run(tool, ["do", "-e", script, "--args", args, "--json"])
            if answer == "\"none\"" {
                guard run(tool, ["new", URL(filePath: folder).lastPathComponent, "--cwd", folder]) != nil else {
                    return "Rex couldn’t start a session."
                }
                answer = run(tool, ["do", "-e", script, "--args", args, "--json"])
            }
            switch answer {
            case "\"shown\"": return nil
            case "\"locked\"": return "To go to the session, turn on Remote Control in Rex’s Settings, under General."
            case "\"none\"": return "Rex couldn’t show the session."
            default: return "Rex couldn’t be reached."
            }
        }.value
        if problem == nil, let rex = NSWorkspace.shared.urlForApplication(withBundleIdentifier: RexThemes.rexBundleID) {
            let configuration = NSWorkspace.OpenConfiguration()
            configuration.activates = true
            _ = try? await NSWorkspace.shared.openApplication(at: rex, configuration: configuration)
        }
        return problem
    }

    /// What `tool` printed, or nil when it failed.
    private static func run(_ tool: String, _ args: [String]) -> String? {
        let process = Process()
        process.executableURL = URL(filePath: tool)
        process.arguments = args
        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = FileHandle.nullDevice
        guard (try? process.run()) != nil else { return nil }
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { return nil }
        return String(decoding: data, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
