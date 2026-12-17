import AppKit

/// ⇧⌘P's palette lists the main menu's items, so a command added to the menu shows there with
/// its shortcut, and picking one does what the menu would.
@MainActor
enum Commands {
    /// Text editing acts on whatever has focus, the palette's own field once it's open.
    private static let skipped: Set<Selector> = [
        Selector(("undo:")), Selector(("redo:")), #selector(NSText.cut(_:)), #selector(NSText.copy(_:)),
        #selector(NSText.paste(_:)), #selector(NSText.selectAll(_:)), #selector(AppDelegate.commandPalette(_:)),
    ]

    /// Each item as { id, title, menu, key }, the id being where it sits in the menu.
    static func list() -> [[String: Any]] {
        var list: [[String: Any]] = []
        for (m, top) in (NSApp.mainMenu?.items ?? []).enumerated() {
            for (i, item) in (top.submenu?.items ?? []).enumerated() where !item.isHidden {
                // A menu within, such as View › Spaces: its items, each named with it. Only
                // Trike's own; those macOS fills in (Services, the window's tiling) are left out.
                if let sub = item.submenu {
                    for (j, inner) in sub.items.enumerated() {
                        guard let action = inner.action, NSApp.delegate?.responds(to: action) == true else { continue }
                        list.append(["id": "\(m).\(i).\(j)", "title": "\(item.title): \(title(inner))",
                                     "menu": top.title, "key": shortcut(inner)])
                    }
                    continue
                }
                guard let action = item.action, !item.isSeparatorItem, !skipped.contains(action) else { continue }
                if action == #selector(AppDelegate.showInRex(_:)), !Integrations.rex { continue }
                list.append(["id": "\(m).\(i)", "title": title(item), "menu": top.title, "key": shortcut(item)])
            }
        }
        return list
    }

    private static func title(_ item: NSMenuItem) -> String { item.title.replacingOccurrences(of: "…", with: "") }

    static func run(_ id: String) {
        let at = id.split(separator: ".").compactMap { Int($0) }
        guard at.count >= 2, var item = NSApp.mainMenu?.items[safe: at[0]]?.submenu?.items[safe: at[1]] else { return }
        if at.count == 3, let inner = item.submenu?.items[safe: at[2]] { item = inner }
        guard let action = item.action else { return }
        NSApp.sendAction(action, to: item.target, from: item)
    }

    /// As the menu shows it: ⌃⌥⇧⌘ and the key.
    private static func shortcut(_ item: NSMenuItem) -> String {
        guard !item.keyEquivalent.isEmpty else { return "" }
        let mods = item.keyEquivalentModifierMask
        var text = ""
        if mods.contains(.control) { text += "⌃" }
        if mods.contains(.option) { text += "⌥" }
        if mods.contains(.shift) { text += "⇧" }
        if mods.contains(.command) { text += "⌘" }
        switch item.keyEquivalent {
        case "\r": text += "↩"
        default: text += item.keyEquivalent.uppercased()
        }
        return text
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? { indices.contains(index) ? self[index] : nil }
}
