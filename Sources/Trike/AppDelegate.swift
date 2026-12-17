import AppKit
import UniformTypeIdentifiers

/// Every way of opening something ends in `application(_:open:)`: the `trike` CLI
/// (`open -b`), Finder's Open With, the Dock icon, ⌘O. LaunchServices keeps the app to one
/// instance, so a second `trike <path>` goes to the window that is already up.
@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuItemValidation {
    let state = AppState()
    private var mainWindow: MainWindow?
    private var settingsWindow: SettingsWindow?

    func applicationWillFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = Self.menu()
        Self.updateSpacesMenu()
        Appearance.apply()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        showWindow()
        offerMarkdownDefault()
    }

    // MARK: Default app for Markdown

    private static let markdown = UTType("net.daringfireball.markdown") ?? .plainText
    private static let askedKey = "askedMarkdownDefault"

    var isMarkdownDefault: Bool {
        NSWorkspace.shared.urlForApplication(toOpen: Self.markdown)?.standardizedFileURL
            == Bundle.main.bundleURL.standardizedFileURL
    }

    /// Asks once, on the first launch, whether Markdown files should open in Trike.
    private func offerMarkdownDefault() {
        guard !UserDefaults.standard.bool(forKey: Self.askedKey), !isMarkdownDefault else { return }
        UserDefaults.standard.set(true, forKey: Self.askedKey)
        let alert = NSAlert()
        alert.messageText = "Open Markdown files with Trike?"
        alert.informativeText = "Double-clicking a .md file in Finder will open it here. You can change this later in Settings."
        alert.addButton(withTitle: "Use Trike")
        alert.addButton(withTitle: "Not Now")
        guard let window = mainWindow?.window else { return }
        alert.beginSheetModal(for: window) { [weak self] response in
            if response == .alertFirstButtonReturn { self?.makeMarkdownDefault(nil) }
        }
    }

    /// macOS asks the user to confirm before it changes the default app.
    @objc func makeMarkdownDefault(_ sender: Any?) {
        NSWorkspace.shared.setDefaultApplication(at: Bundle.main.bundleURL, toOpen: Self.markdown) { error in
            Task { @MainActor in
                if let error { NSAlert(error: error).runModal() }
                self.settingsWindow?.refresh()
            }
        }
    }

    /// Files and folders open as items; a web address (Rex hands one over with the pane's
    /// folder) opens in the shown folder's browser, or its Design mode when it is Doop's.
    func application(_ application: NSApplication, open urls: [URL]) {
        urls.filter(\.isFileURL).forEach(state.open)
        showWindow()
        urls.filter { MainWindow.isExternal($0) && !$0.isFileURL }.forEach { mainWindow?.openWeb($0) }
    }

    func applicationDidBecomeActive(_ notification: Notification) {
        mainWindow?.refreshTheme()
        settingsWindow?.refresh()
        state.refreshBranches()
        Editors.refresh()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { showWindow() }
        return true
    }

    /// As in other Mac apps, closing the window leaves Trike running in the Dock with what is
    /// open; ⌘Q quits, and the next launch opens it all again.
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

    private func showWindow() {
        let mainWindow = self.mainWindow ?? MainWindow(state: state)
        self.mainWindow = mainWindow
        mainWindow.window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    @objc func openDocument(_ sender: Any?) {
        openPanel()
    }

    /// The open panel for files and folders, or for one of them when the start page asks.
    func openPanel(files: Bool = true, folders: Bool = true) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = files
        panel.canChooseDirectories = folders
        panel.allowsMultipleSelection = true
        guard panel.runModal() == .OK else { return }
        application(NSApp, open: panel.urls)
    }

    /// ⌘,: one Settings window, made the first time.
    @objc func showSettings(_ sender: Any?) {
        showSettings(page: nil)
    }

    /// The Settings window at `page`, such as spaces from the sidebar's spaces menu.
    func showSettings(page: String?) {
        if settingsWindow == nil {
            let settings = SettingsWindow()
            settings.onThemeChange = { [weak self] in self?.mainWindow?.refreshTheme() }
            settings.onStateChange = { [weak self] in
                self?.mainWindow?.refreshState()
                Self.updateSpacesMenu()
            }
            settingsWindow = settings
        }
        settingsWindow?.show(page: page)
    }

    /// ⌃1–9, as Aside's: the sidebar's spaces in order, Default first.
    @objc func goToSpace(_ sender: NSMenuItem) {
        mainWindow?.send("goToSpace", sender.tag)
    }

    /// View › Spaces: one item for each space with its key, there once Settings has a space.
    private static let spacesItem = NSMenuItem(title: "Spaces", action: nil, keyEquivalent: "")

    static func updateSpacesMenu() {
        let menu = NSMenu(title: "Spaces")
        let names = Spaces.names
        for (index, name) in names.prefix(9).enumerated() {
            let item = NSMenuItem(title: name, action: #selector(AppDelegate.goToSpace(_:)), keyEquivalent: String(index + 1))
            item.keyEquivalentModifierMask = .control
            item.tag = index
            menu.addItem(item)
        }
        spacesItem.submenu = menu
        spacesItem.isHidden = names.count < 2
    }

    @objc func showAbout(_ sender: Any?) {
        AboutWindow.show()
    }

    @objc func toggleTrikeSidebar(_ sender: Any?) {
        mainWindow?.toggleSidebar()
    }

    /// ⌘P: the page opens its palette of the folder's files.
    /// ⌘E, as in Obsidian: a Markdown file between read and edit, HTML and SVG between rendered
    /// and their source.
    @objc func toggleEditing(_ sender: Any?) {
        mainWindow?.send("toggleView", nil)
    }

    /// ⇧⌘↩, as Rex zooms a pane: the file alone, full screen, for reading or presenting.
    @objc func toggleFocus(_ sender: Any?) { mainWindow?.send("focus", nil) }

    /// ⌥⌘L, as the Naps mod has it in Herdr: Trike light while macOS is dark, or dark while it's
    /// light, as for presenting; again, and Trike follows macOS. Not kept past quitting.
    @objc func toggleAppearance(_ sender: Any?) {
        Appearance.toggle()
        settingsWindow?.refresh()
    }

    /// ⌥Z, as VS Code's: long lines on or off for every file, kept as Settings keeps it.
    @objc func toggleWordWrap(_ sender: Any?) {
        WordWrap.on.toggle()
        mainWindow?.refreshState()
        settingsWindow?.refresh()
    }

    // The page decides what ⌘+, ⌘- and ⌘0 make larger: the text it was last used in, or all of it.
    @objc func zoomIn(_ sender: Any?) { mainWindow?.send("zoomKey", 1) }
    @objc func zoomOut(_ sender: Any?) { mainWindow?.send("zoomKey", -1) }
    @objc func actualSize(_ sender: Any?) { mainWindow?.send("zoomKey", 0) }

    @objc func quickOpen(_ sender: Any?) {
        mainWindow?.send("quickOpen", nil)
    }

    /// ⇧⌘P: the same palette, listing the menu's commands.
    /// ⌘N and ⇧⌘N: a new file or folder in the tree, beside the file shown.
    @objc func newFile(_ sender: Any?) {
        mainWindow?.send("treeEdit", ["action": "newFile"])
    }

    @objc func newFolder(_ sender: Any?) {
        mainWindow?.send("treeEdit", ["action": "newFolder"])
    }

    /// ⌃R, as VS Code: the folders and files opened lately.
    @objc func openRecent(_ sender: Any?) {
        mainWindow?.send("openRecent", nil)
    }

    /// ⇧⌘E, back the way Rex's ⇧⌘E came: the Rex terminal working in the shown item's folder.
    @objc func showInRex(_ sender: Any?) {
        guard Integrations.rex, let path = state.selected?.path else { NSSound.beep(); return }
        Self.showInRex(path, window: mainWindow?.window)
    }

    /// Show in Rex is there while Rex is turned on in Settings; Word Wrap is ticked while on.
    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        if item.action == #selector(toggleWordWrap(_:)) {
            item.state = WordWrap.on ? .on : .off
            return true
        }
        guard item.action == #selector(showInRex(_:)) else { return true }
        item.isHidden = !Integrations.rex
        return Integrations.rex
    }

    static func showInRex(_ path: String, window: NSWindow?) {
        Task {
            guard let problem = await RexSessions.show(path) else { return }
            let alert = NSAlert()
            alert.messageText = problem
            if let window { alert.beginSheetModal(for: window, completionHandler: nil) } else { alert.runModal() }
        }
    }

    @objc func commandPalette(_ sender: Any?) {
        mainWindow?.send("commandPalette", nil)
    }

    /// ⌘F, ⌘G, ⇧⌘G: the view shown finds in its own text.
    @objc func find(_ sender: Any?) { mainWindow?.send("find", "open") }
    @objc func findNext(_ sender: Any?) { mainWindow?.send("find", "next") }
    @objc func findPrevious(_ sender: Any?) { mainWindow?.send("find", "previous") }
    /// ⇧⌘F: the sidebar searches the folder shown.
    @objc func findInFolder(_ sender: Any?) { mainWindow?.send("findInFolder", nil) }

    /// The page closes the tab shown, or asks for the window to close when none is left.
    @objc func closeTab(_ sender: Any?) {
        // Another window in front (Settings) has no tabs: ⌘W closes it.
        if let key = NSApp.keyWindow, key !== mainWindow?.window {
            key.performClose(sender)
            return
        }
        // With the window closed there is no tab to close.
        guard let mainWindow, mainWindow.window.isVisible else { return }
        mainWindow.send("closeTab", nil)
    }

    private static func menu() -> NSMenu {
        let main = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem]) {
            let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
            let menu = NSMenu(title: title)
            items.forEach(menu.addItem)
            item.submenu = menu
            main.addItem(item)
        }
        func item(_ title: String, _ action: Selector, _ key: String, _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
            item.keyEquivalentModifierMask = mods
            return item
        }
        // As Rex's: About, Settings, Services, hiding, Quit.
        let settings = item("Settings…", #selector(showSettings(_:)), ",")
        settings.image = NSImage(systemSymbolName: "gearshape", accessibilityDescription: nil)
        let services = NSMenuItem(title: "Services", action: nil, keyEquivalent: "")
        services.submenu = NSMenu(title: "Services")
        NSApp.servicesMenu = services.submenu
        add("Trike", [
            item("About Trike", #selector(showAbout(_:)), ""),
            .separator(),
            settings,
            .separator(),
            services,
            .separator(),
            item("Hide Trike", #selector(NSApplication.hide(_:)), "h"),
            item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            item("Show All", #selector(NSApplication.unhideAllApplications(_:)), ""),
            .separator(),
            item("Quit Trike", #selector(NSApplication.terminate(_:)), "q"),
        ])
        add("File", [
            item("New File…", #selector(newFile(_:)), "n"),
            item("New Folder…", #selector(newFolder(_:)), "n", [.command, .shift]),
            .separator(),
            item("Open…", #selector(openDocument(_:)), "o"),
            item("Open Recent…", #selector(openRecent(_:)), "r", [.control]),
            item("Go to File…", #selector(quickOpen(_:)), "p"),
            item("Show in Rex", #selector(showInRex(_:)), "e", [.command, .shift]),
            .separator(),
            item("Close Tab", #selector(closeTab(_:)), "w"),
            item("Close Window", #selector(NSWindow.performClose(_:)), "w", [.command, .shift]),
        ])
        add("Edit", [
            item("Undo", Selector(("undo:")), "z"),
            item("Redo", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"),
            item("Copy", #selector(NSText.copy(_:)), "c"),
            item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Select All", #selector(NSText.selectAll(_:)), "a"),
            .separator(),
            item("Find…", #selector(find(_:)), "f"),
            item("Find Next", #selector(findNext(_:)), "g"),
            item("Find Previous", #selector(findPrevious(_:)), "g", [.command, .shift]),
            item("Find in Folder…", #selector(findInFolder(_:)), "f", [.command, .shift]),
        ])
        add("View", [
            item("Command Palette…", #selector(commandPalette(_:)), "p", [.command, .shift]),
            .separator(),
            item("Read / Edit", #selector(toggleEditing(_:)), "e"),
            item("Focus", #selector(toggleFocus(_:)), "\r", [.command, .shift]),
            item("Word Wrap", #selector(toggleWordWrap(_:)), "z", [.option]),
            item("Switch Light and Dark", #selector(toggleAppearance(_:)), "l", [.command, .option]),
            .separator(),
            item("Actual Size", #selector(actualSize(_:)), "0"),
            item("Zoom In", #selector(zoomIn(_:)), "="),
            item("Zoom Out", #selector(zoomOut(_:)), "-"),
            .separator(),
            item("Toggle Sidebar", #selector(toggleTrikeSidebar(_:)), "s", [.command, .control]),
            spacesItem,
            .separator(),
            // ⌃⌘F, and fn-F through it; AppKit names it Exit Full Screen while in full screen.
            item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        add("Window", [
            item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Zoom", #selector(NSWindow.performZoom(_:)), ""),
        ])
        return main
    }
}
