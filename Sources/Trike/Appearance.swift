import AppKit

/// Trike light or dark apart from macOS (⌥⌘L, and focus mode's button). A change made in focus
/// mode lasts only while it's on (MainWindow's `focus` call saves and restores).
@MainActor
enum Appearance {
    /// Light while macOS is dark, dark while it's light; again, and Trike follows macOS.
    static func toggle() {
        if NSApp.appearance != nil {
            NSApp.appearance = nil
        } else {
            let dark = NSApp.effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            NSApp.appearance = NSAppearance(named: dark ? .aqua : .darkAqua)
        }
    }

    private static var saved: NSAppearance?? = nil

    /// Focus mode coming on: what it changes is undone when it goes off.
    static func save() { saved = .some(NSApp.appearance) }

    static func restore() {
        guard let before = saved else { return }
        NSApp.appearance = before
        saved = nil
    }
}
