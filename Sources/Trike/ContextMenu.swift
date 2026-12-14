import AppKit

/// The native right-click menu for a file, a folder or an open item: open it in an editor,
/// reveal it in Finder, copy its path, close the item; in the tree, make, rename, copy or trash.
@MainActor
enum ContextMenu {
    /// `root` is the tree's empty room below its rows: the folder shown.
    enum Kind: String { case file, folder, root, item }

    /// Shows the menu at the pointer in `view`; `onClose` takes an open item out of the list, and
    /// `onEdit` hands the tree what to do ("newFile", "newFolder", "rename", "duplicate", "trash").
    static func show(for path: String, kind: Kind, in view: NSView, onClose: @escaping () -> Void,
                     onEdit: @escaping (String) -> Void) {
        let menu = NSMenu()
        if let editor = Editors.preferred {
            menu.addItem(action("Open in \(editor.name)", icon: icon(editor.url)) { Editors.open(path, in: editor) })
        }
        // The code editors first, whatever the file is, then every other app that can open it,
        // as in Finder.
        let preferred = Editors.preferred?.url.path
        let editors = Editors.all.map(\.url).filter { $0.path != preferred }
        let others = Editors.apps(for: path).filter { app in app.path != preferred && !Editors.all.contains { $0.url.path == app.path } }
        if !editors.isEmpty || !others.isEmpty {
            let openWith = NSMenuItem(title: "Open With", action: nil, keyEquivalent: "")
            let submenu = NSMenu()
            for app in editors { submenu.addItem(appItem(app, path)) }
            if !editors.isEmpty && !others.isEmpty { submenu.addItem(.separator()) }
            for app in others { submenu.addItem(appItem(app, path)) }
            openWith.submenu = submenu
            menu.addItem(openWith)
        }
        if menu.numberOfItems > 0 { menu.addItem(.separator()) }
        menu.addItem(action("Reveal in Finder") { NSWorkspace.shared.activateFileViewerSelecting([URL(filePath: path)]) })
        if Integrations.rex {
            menu.addItem(action("Show in Rex") { AppDelegate.showInRex(path, window: view.window) })
        }
        menu.addItem(action("Copy Path") {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(path, forType: .string)
        })
        if kind != .item {
            menu.addItem(.separator())
            menu.addItem(action("New File…") { onEdit("newFile") })
            menu.addItem(action("New Folder…") { onEdit("newFolder") })
        }
        if kind == .file || kind == .folder {
            menu.addItem(.separator())
            menu.addItem(action("Rename…") { onEdit("rename") })
            menu.addItem(action("Duplicate") { onEdit("duplicate") })
            menu.addItem(action("Move to Trash") { onEdit("trash") })
        }
        if kind == .item {
            menu.addItem(.separator())
            menu.addItem(action("Close", run: onClose))
        }
        let point = view.convert(view.window?.mouseLocationOutsideOfEventStream ?? .zero, from: nil)
        menu.popUp(positioning: nil, at: point, in: view)
    }

    private static func appItem(_ app: URL, _ path: String) -> NSMenuItem {
        let name = FileManager.default.displayName(atPath: app.path).replacingOccurrences(of: ".app", with: "")
        return action(name, icon: icon(app)) { Editors.open(path, with: app) }
    }

    private static func icon(_ app: URL) -> NSImage {
        let image = NSWorkspace.shared.icon(forFile: app.path)
        image.size = NSSize(width: 16, height: 16)
        return image
    }

    private static func action(_ title: String, icon: NSImage? = nil, run: @escaping () -> Void) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: #selector(Action.fire), keyEquivalent: "")
        let target = Action(run)
        item.target = target
        item.representedObject = target  // the item keeps its target alive
        item.image = icon
        return item
    }

    private final class Action: NSObject {
        let run: () -> Void
        init(_ run: @escaping () -> Void) { self.run = run }
        @objc func fire() { run() }
    }
}
