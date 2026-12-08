// Draws the app icon: a macOS icon tile with the logo pushed into its bottom-right corner,
// cut off by the tile like the logo itself is cut off at its bottom and right.
//   swift scripts/icon.swift <logo.svg> <out.png> [background hex] [logo scale]
import AppKit

let args = CommandLine.arguments
guard args.count >= 3, let logo = NSImage(contentsOfFile: args[1]) else {
    FileHandle.standardError.write("usage: icon.swift <logo.svg> <out.png> [hex] [scale]\n".data(using: .utf8)!)
    exit(1)
}
let hex = args.count > 3 ? args[3] : "F4F5F7"
let scale = args.count > 4 ? Double(args[4]) ?? 0.95 : 0.95

func color(_ hex: String) -> NSColor {
    let v = UInt32(hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0
    return NSColor(srgbRed: Double(v >> 16 & 0xFF) / 255, green: Double(v >> 8 & 0xFF) / 255,
                   blue: Double(v & 0xFF) / 255, alpha: 1)
}

// Apple's icon grid: a 824 pt tile with 100 pt of margin on a 1024 pt canvas.
let canvas = 1024.0
let tile = NSRect(x: 100, y: 100, width: 824, height: 824)
let radius = 185.4

let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(canvas), pixelsHigh: Int(canvas),
                           bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                           colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)

let shape = NSBezierPath(roundedRect: tile, xRadius: radius, yRadius: radius)
NSGraphicsContext.saveGraphicsState()
let shadow = NSShadow()
shadow.shadowColor = NSColor.black.withAlphaComponent(0.28)
shadow.shadowOffset = NSSize(width: 0, height: -10)
shadow.shadowBlurRadius = 24
shadow.set()
color(hex).setFill()
shape.fill()
NSGraphicsContext.restoreGraphicsState()

// The body's right and bottom edges on the tile's, a little past so no seam shows. In
// trike-refined.svg (viewBox 415 425 515 515) the body ends at x 921 and y 929. AppKit's y
// goes up.
shape.addClip()
let side = tile.width * scale
let unit = side / 515
let overshoot = 3.0
let frame = NSRect(x: tile.maxX + overshoot - (921 - 415) * unit,
                   y: tile.minY - overshoot - side + (929 - 425) * unit,
                   width: side, height: side)
// Square off the body's rounded corner (x 786–921, y 793–929) so a larger logo leaves no
// gap there; the tile's own corner rounds it instead.
color("292C34").setFill()
NSRect(x: frame.minX + (786 - 415) * unit, y: tile.minY - overshoot,
       width: tile.maxX - frame.minX - (786 - 415) * unit + overshoot,
       height: (929 - 793) * unit + overshoot).fill()
logo.draw(in: frame)

NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[2]))
