import AppKit

/// Focus mode's light-or-dark button for pages the shell lays a native view over (HTML, Quick
/// Look, the browser), which cover the page's own button in the corner: the same button, drawn
/// natively above them, shown while the pointer is in the top right corner.
@MainActor
final class FocusCorner: NSView {
    private let button = NSButton()

    override init(frame: NSRect) {
        super.init(frame: NSRect(x: 0, y: 0, width: 160, height: 80))
        button.isBordered = false
        button.bezelStyle = .accessoryBarAction
        button.imagePosition = .imageOnly
        button.contentTintColor = .secondaryLabelColor
        button.target = self
        button.action = #selector(toggle)
        button.alphaValue = 0
        addSubview(button)
        addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .activeAlways, .inVisibleRect],
                                       owner: self, userInfo: nil))
        update()
    }

    required init?(coder: NSCoder) { fatalError() }

    /// Its place: 14 points down, 26 square, clear of the page's scroll bar at the right.
    override func layout() {
        super.layout()
        button.frame = NSRect(x: bounds.width - 28 - 26, y: isFlipped ? 14 : bounds.height - 14 - 26, width: 26, height: 26)
    }

    /// The symbol for what a click switches to, after the appearance changed.
    func update() {
        let dark = NSApp.effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        let config = NSImage.SymbolConfiguration(pointSize: 14, weight: .regular)
        button.image = NSImage(systemSymbolName: dark ? "sun.max" : "moon", accessibilityDescription: nil)?
            .withSymbolConfiguration(config)
        button.toolTip = dark ? "Light (⌥⌘L)" : "Dark (⌥⌘L)"
    }

    @objc private func toggle() { Appearance.toggle() }

    override func mouseEntered(with event: NSEvent) { button.animator().alphaValue = 1 }
    override func mouseExited(with event: NSEvent) { button.animator().alphaValue = 0 }

    /// Clicks go to the button alone; the rest of the corner is the page's beneath.
    override func hitTest(_ point: NSPoint) -> NSView? {
        let local = convert(point, from: superview)
        return button.frame.contains(local) ? button : nil
    }
}
