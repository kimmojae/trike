import AppKit
import SwiftUI

/// Trike › About Trike, laid out as Rex's: the icon, the name, the version, what's new and a
/// button that copies the version for a bug report.
@MainActor
final class AboutWindow {
    private static var shown: NSWindow?

    static func show() {
        if let window = shown {
            window.makeKeyAndOrderFront(nil)
            return
        }
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 280, height: 300),
                              styleMask: [.titled, .closable, .fullSizeContentView],
                              backing: .buffered, defer: false)
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.isMovableByWindowBackground = true
        window.isReleasedWhenClosed = false
        window.standardWindowButton(.miniaturizeButton)?.isEnabled = false
        window.standardWindowButton(.zoomButton)?.isEnabled = false
        // As tall as what it shows.
        let view = NSHostingView(rootView: AboutView())
        window.contentView = view
        window.setContentSize(view.fittingSize)
        window.center()
        window.makeKeyAndOrderFront(nil)
        shown = window
    }

    /// The version Info.plist gives, nil when run outside the app.
    static var shortVersion: String? {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String
    }

    static var version: String { shortVersion ?? "?" }

    static var build: String {
        Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "?"
    }

    /// The version as a bug report wants it: Trike's, then the Mac's.
    static var info: String {
        let os = ProcessInfo.processInfo.operatingSystemVersion
        return "Trike \(version) (\(build))\nmacOS \(os.majorVersion).\(os.minorVersion).\(os.patchVersion)"
    }
}

private struct AboutView: View {
    @State private var copied = false

    var body: some View {
        VStack(spacing: 0) {
            // The triceratops alone, as Rex shows its dinosaur: no tile behind it.
            Image(nsImage: Self.logo)
                .resizable()
                .frame(width: 68, height: 68)
                .padding(.bottom, 12)
            Text("Trike")
                .font(.system(size: 15, weight: .bold))
                .padding(.bottom, 6)
            Text("Version \(AboutWindow.version)")
                .font(.system(size: 13))
            Text("Build \(AboutWindow.build)")
                .font(.system(size: 13))
                .foregroundStyle(.secondary)
                .padding(.top, 2)
            Link("What’s new", destination: URL(string: "https://github.com/kimmojae/trike/commits/main")!)
                .font(.system(size: 13))
                .padding(.top, 4)
            Button {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(AboutWindow.info, forType: .string)
                copied = true
            } label: {
                Label(copied ? "Copied" : "Copy Version Info", systemImage: copied ? "checkmark" : "doc.on.doc")
            }
            .padding(.top, 16)
        }
        .padding(.top, 30)
        .padding(.bottom, 20)
        .frame(width: 280)
    }

    private static let logo: NSImage = Bundle.main.url(forResource: "logo", withExtension: "png", subdirectory: "Web")
        .flatMap(NSImage.init(contentsOf:)) ?? NSApp.applicationIconImage
}
