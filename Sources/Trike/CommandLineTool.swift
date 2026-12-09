import AppKit

/// The `trike` command, installed as VS Code and Cursor install theirs: a link in
/// /usr/local/bin, which every shell has on its PATH, to the script inside the app. The folder
/// belongs to root, so macOS asks for an administrator's password when the link can't be made
/// as the user.
@MainActor
enum CommandLineTool {
    static let link = URL(filePath: "/usr/local/bin/trike")

    /// The script in the app (`bin/trike`, copied in by scripts/bundle.sh).
    private static var script: URL? {
        Bundle.main.url(forResource: "trike", withExtension: nil, subdirectory: "bin")
    }

    static var isInstalled: Bool {
        guard let script, let target = try? FileManager.default.destinationOfSymbolicLink(atPath: link.path) else { return false }
        return target == script.path
    }

    /// Makes the link, replacing an older one (from a Trike elsewhere). Returns why it failed,
    /// or nil when it worked or the password was cancelled.
    static func install() -> String? {
        guard let script else { return "The app has no trike script. Build it with scripts/bundle.sh." }
        let manager = FileManager.default
        // Something that isn't a link is someone else's; leave it be.
        if manager.fileExists(atPath: link.path), (try? manager.destinationOfSymbolicLink(atPath: link.path)) == nil {
            return "There is already a file at \(link.path)."
        }
        try? manager.removeItem(at: link)
        if (try? manager.createSymbolicLink(at: link, withDestinationURL: script)) != nil { return nil }

        // As an administrator. AppleScript's `quoted form of` quotes the paths for the shell.
        let source = """
        do shell script "/bin/mkdir -p /usr/local/bin && /bin/ln -sf " & quoted form of \(literal(script.path)) & " " & quoted form of \(literal(link.path)) ¬
          with prompt "Trike wants to install the trike command." with administrator privileges
        """
        var error: NSDictionary?
        NSAppleScript(source: source)?.executeAndReturnError(&error)
        guard let error, (error[NSAppleScript.errorNumber] as? Int) != -128 else { return nil }
        return error[NSAppleScript.errorMessage] as? String ?? "The trike command couldn't be installed."
    }

    /// `text` as an AppleScript string literal.
    private static func literal(_ text: String) -> String {
        "\"" + text.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"") + "\""
    }
}
