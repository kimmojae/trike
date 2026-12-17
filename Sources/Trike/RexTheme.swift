import AppKit

/// A theme from Rex's `themes.json`. The web page takes `css` as is; Swift only needs the
/// sidebar colour for the window background.
struct RexTheme: Equatable {
    let id: String
    let name: String
    let appearance: String
    let css: [String: String]

    var json: [String: Any] { ["id": id, "name": name, "appearance": appearance, "css": css] }

    var sidebar: NSColor? { Self.color(css["--super-sidebar"]) }

    /// "R G B" (0–255), the form of the plain variables.
    private static func color(_ value: String?) -> NSColor? {
        let parts = value?.split(separator: " ").compactMap { Double($0) } ?? []
        guard parts.count == 3 else { return nil }
        return NSColor(srgbRed: parts[0] / 255, green: parts[1] / 255, blue: parts[2] / 255, alpha: 1)
    }
}

/// The theme for the current system appearance: the one picked in Settings, else the one Rex
/// uses. Rex is asked again each time, so changing its theme shows here the next time Trike
/// comes forward.
enum RexThemes {
    static let rexBundleID = "com.superlogical.rex"

    /// The theme for `dark` among `themes`, read from Rex unless given.
    static func current(dark: Bool, among themes: [RexTheme] = all()) -> RexTheme? {
        let id = chosen(dark: dark) ?? rexChoice(dark: dark)
        return themes.first { $0.id == id } ?? themes.first { $0.appearance == (dark ? "dark" : "light") }
    }

    static func all() -> [RexTheme] { load() }

    /// The theme picked in Settings for an appearance, or nil to follow Rex.
    static func chosen(dark: Bool) -> String? {
        UserDefaults.standard.string(forKey: dark ? "themeDark" : "themeLight")
    }

    static func choose(_ id: String?, dark: Bool) {
        UserDefaults.standard.set(id, forKey: dark ? "themeDark" : "themeLight")
    }

    /// The theme Rex uses for an appearance.
    static func rexChoice(dark: Bool) -> String? {
        rexSetting(dark ? "Workspace.darkThemeID" : "Workspace.lightThemeID")
    }

    /// The font Rex's terminal uses, so code here reads the same.
    static func terminalFont() -> String? {
        rexSetting("Workspace.terminalFontName")
    }

    /// One of Rex's settings, read afresh.
    private static func rexSetting(_ key: String) -> String? {
        CFPreferencesAppSynchronize(rexBundleID as CFString)
        return CFPreferencesCopyAppValue(key as CFString, rexBundleID as CFString) as? String
    }

    private static func load() -> [RexTheme] {
        guard let rex = NSWorkspace.shared.urlForApplication(withBundleIdentifier: rexBundleID) else { return [] }
        let url = rex.appending(path: "Contents/Resources/SuperUI_SuperDesignTokens.bundle/Contents/Resources/themes.json")
        guard let data = try? Data(contentsOf: url),
              let list = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]]
        else { return [] }
        return list.compactMap { t in
            guard let id = t["id"] as? String, let css = t["cssVariables"] as? [String: String] else { return nil }
            return RexTheme(id: id, name: t["name"] as? String ?? id,
                            appearance: t["appearance"] as? String ?? "dark", css: css)
        }
    }
}
