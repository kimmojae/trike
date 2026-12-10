import AppKit

/// DoopBox, the Mac app that runs Doop locally (github.com/kimmojae/doopbox): Trike only shows
/// Doop, so when it isn't running the Design mode offers to open DoopBox, which starts it.
@MainActor
enum DoopBox {
    static let bundleID = "com.hjkim.doopbox"

    static var isInstalled: Bool {
        NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundleID) != nil
    }

    /// Opens DoopBox behind Trike, so the Design mode stays in front while Doop starts.
    static func open() {
        guard let app = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundleID) else { return }
        let config = NSWorkspace.OpenConfiguration()
        config.activates = false
        NSWorkspace.shared.openApplication(at: app, configuration: config)
    }
}
