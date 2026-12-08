import AppKit
import UniformTypeIdentifiers

/// Every way of opening something ends in `application(_:open:)`: the `trike` CLI
/// (`open -b`), Finder's Open With, the Dock icon, ⌘O. LaunchServices keeps the app to one
/// instance, so a second `trike <path>` goes to the window that is already up.
@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    let state = AppState()
    private var mainWindow: MainWindow?

    func applicationWillFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = Self.menu()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        showWindow()
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        urls.forEach(state.open)
        showWindow()
    }

    func applicationDidBecomeActive(_ notification: Notification) {
        mainWindow?.refreshTheme()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { showWindow() }
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private func showWindow() {
        let mainWindow = self.mainWindow ?? MainWindow(state: state)
        self.mainWindow = mainWindow
        mainWindow.window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    @objc func openDocument(_ sender: Any?) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = true
        panel.allowsMultipleSelection = true
        guard panel.runModal() == .OK else { return }
        application(NSApp, open: panel.urls)
    }

    @objc func toggleTrikeSidebar(_ sender: Any?) {
        mainWindow?.toggleSidebar()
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
        add("Trike", [
            item("Trike 가리기", #selector(NSApplication.hide(_:)), "h"),
            item("기타 가리기", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            .separator(),
            item("Trike 종료", #selector(NSApplication.terminate(_:)), "q"),
        ])
        add("파일", [
            item("열기…", #selector(openDocument(_:)), "o"),
            .separator(),
            item("창 닫기", #selector(NSWindow.performClose(_:)), "w"),
        ])
        add("편집", [
            item("실행 취소", Selector(("undo:")), "z"),
            item("실행 복귀", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("오려두기", #selector(NSText.cut(_:)), "x"),
            item("복사", #selector(NSText.copy(_:)), "c"),
            item("붙여넣기", #selector(NSText.paste(_:)), "v"),
            item("모두 선택", #selector(NSText.selectAll(_:)), "a"),
        ])
        add("보기", [
            item("사이드바 보기/가리기", #selector(toggleTrikeSidebar(_:)), "s", [.command, .control]),
        ])
        add("윈도우", [
            item("최소화", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("확대/축소", #selector(NSWindow.performZoom(_:)), ""),
        ])
        return main
    }
}
