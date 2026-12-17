import AppKit

/// Trike light, dark, or following macOS (Settings › Themes, as Rex's Color scheme), kept for the
/// next launch. ⌥⌘L and focus mode's button switch it too; a change made in focus mode lasts
/// only while it's on (MainWindow's `focus` call saves and restores).
@MainActor
enum Appearance {
    enum Mode: String { case auto, light, dark }

    static var mode: Mode {
        UserDefaults.standard.string(forKey: "appearance").flatMap(Mode.init(rawValue:)) ?? .auto
    }

    static func set(_ mode: Mode) {
        UserDefaults.standard.set(mode == .auto ? nil : mode.rawValue, forKey: "appearance")
        apply()
    }

    /// The saved mode put on the app, at launch and on each change.
    static func apply() {
        NSApp.appearance = switch mode {
        case .auto: nil
        case .light: NSAppearance(named: .aqua)
        case .dark: NSAppearance(named: .darkAqua)
        }
    }

    /// Whether Trike shows dark now, by its own mode or by macOS's.
    static var isDark: Bool {
        NSApp.effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
    }

    /// Light while Trike is dark, dark while it's light; from either, back to following macOS.
    static func toggle() {
        set(mode != .auto ? .auto : isDark ? .light : .dark)
    }

    private static var saved: Mode?

    /// Focus mode coming on: what it changes is undone when it goes off.
    static func save() { saved = mode }

    static func restore() {
        guard let before = saved else { return }
        set(before)
        saved = nil
    }
}
