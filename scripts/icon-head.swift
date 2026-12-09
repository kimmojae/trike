// Cuts away the part of the head the horns hide, for the app icon:
//   swift scripts/icon-head.swift head.png horns.png out.png
// The logo's head runs on under the horns nearly to their tips. Flat, the horns hide it; as an
// icon, macOS softens the horns' edges and shades them, and the dark head shows round them where
// they stand out over the background. What is kept is the head that shows, less the slivers of it
// along the horns' edges, grown a little under the horns so no gap opens where the two meet.
import AppKit
import CoreImage

let args = CommandLine.arguments
let head = NSImage(contentsOfFile: args[1])!.cgImage(forProposedRect: nil, context: nil, hints: nil)!
let horns = NSImage(contentsOfFile: args[2])!.cgImage(forProposedRect: nil, context: nil, hints: nil)!
let width = head.width, height = head.height
// Slivers thinner than twice this go; then the head reaches this much further under the horns.
let sliver = Double(width) / 300
let overlap = Double(width) / 200

func pixels(_ image: CGImage) -> [UInt8] {
    var data = [UInt8](repeating: 0, count: width * height * 4)
    let context = CGContext(data: &data, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                            space: CGColorSpace(name: CGColorSpace.sRGB)!,
                            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    return data
}

var headData = pixels(head)
let hornData = pixels(horns)

// The head that shows: where there is head and no horn.
var shown = [UInt8](repeating: 0, count: width * height * 4)
for i in 0..<(width * height) {
    let a: UInt8 = headData[i * 4 + 3] > 127 && hornData[i * 4 + 3] < 128 ? 255 : 0
    shown[i * 4] = a; shown[i * 4 + 1] = a; shown[i * 4 + 2] = a; shown[i * 4 + 3] = 255
}
let shownImage = CIImage(bitmapData: Data(shown), bytesPerRow: width * 4, size: CGSize(width: width, height: height),
                         format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
let grown = shownImage
    .applyingFilter("CIMorphologyMinimum", parameters: ["inputRadius": sliver])
    .applyingFilter("CIMorphologyMaximum", parameters: ["inputRadius": sliver + overlap])
    .cropped(to: shownImage.extent)
var mask = [UInt8](repeating: 0, count: width * height * 4)
CIContext().render(grown, toBitmap: &mask, rowBytes: width * 4, bounds: shownImage.extent, format: .RGBA8,
                   colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)

for i in 0..<(width * height) {
    let keep = Double(mask[i * 4]) / 255
    for c in 0..<4 { headData[i * 4 + c] = UInt8(Double(headData[i * 4 + c]) * keep) }
}

let out = CGContext(data: &headData, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                    space: CGColorSpace(name: CGColorSpace.sRGB)!,
                    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!.makeImage()!
try! NSBitmapImageRep(cgImage: out).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[3]))
