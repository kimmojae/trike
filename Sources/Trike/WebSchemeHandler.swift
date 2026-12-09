import AppKit
import UniformTypeIdentifiers
import WebKit

/// Serves the built page from the app's `Resources/Web` as `trike://app/…`, images on disk
/// that Markdown documents show as `trike://file/<absolute path>`, an image as HEAD has it as
/// `trike://head/<absolute path>` (the before of the diff), and SF Symbols as
/// `trike://symbol/<name>`.
final class WebSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "trike"
    static let indexURL = URL(string: "trike://app/index.html")!

    private let root = Bundle.main.resourceURL?.appending(path: "Web", directoryHint: .isDirectory)
        .standardizedFileURL

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        var data: Data?
        var mime = "application/octet-stream"
        if url.host() == "symbol" {
            data = Self.symbol(String(url.path(percentEncoded: false).dropFirst()))
            mime = "image/png"
        } else if url.host() == "appicon" {
            data = Self.appIcon(url.path(percentEncoded: false))
            mime = "image/png"
        } else if url.host() == "head" {
            let path = url.path(percentEncoded: false)
            if let type = UTType(filenameExtension: URL(filePath: path).pathExtension), type.conforms(to: .image) {
                data = Git.headData(of: path)
                mime = type.preferredMIMEType ?? mime
            }
        } else if let file = file(for: url) {
            data = try? Data(contentsOf: file)
            mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? mime
        }
        guard let data else { return task.didFailWithError(URLError(.fileDoesNotExist)) }
        var headers = [
            "Content-Type": mime,
            "Accept-Ranges": "bytes",
            // CSS masks load in CORS mode, and trike://symbol is another origin than the page.
            "Access-Control-Allow-Origin": "*",
        ]
        // Audio asks for its file in pieces, as `Range: bytes=start-end`.
        var body = data
        var status = 200
        if let range = Self.range(task.request.value(forHTTPHeaderField: "Range"), count: data.count) {
            body = data.subdata(in: range)
            status = 206
            headers["Content-Range"] = "bytes \(range.lowerBound)-\(range.upperBound - 1)/\(data.count)"
        }
        headers["Content-Length"] = "\(body.count)"
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(body)
        task.didFinish()
    }

    /// The bytes a `Range: bytes=start-end` header asks for, end included, within `count`.
    private static func range(_ header: String?, count: Int) -> Range<Int>? {
        guard let header, header.hasPrefix("bytes="), count > 0 else { return nil }
        let bounds = header.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false)
        guard bounds.count == 2 else { return nil }
        if bounds[0].isEmpty, let suffix = Int(bounds[1]) { return max(0, count - suffix)..<count }
        guard let start = Int(bounds[0]), start < count else { return nil }
        let end = Int(bounds[1]).map { min($0, count - 1) } ?? count - 1
        return end >= start ? start..<(end + 1) : nil
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}

    /// An SF Symbol drawn black on clear at 3×, for the page to use as a mask in the theme's
    /// colours. Drawn by macOS at run time, as the symbols' licence asks, not shipped as files.
    private static func symbol(_ name: String) -> Data? {
        if let cached = symbols[name] { return cached }
        let config = NSImage.SymbolConfiguration(pointSize: 15, weight: .regular)
        guard let image = NSImage(systemSymbolName: name, accessibilityDescription: nil)?.withSymbolConfiguration(config),
              let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(image.size.width * 3),
                                         pixelsHigh: Int(image.size.height * 3), bitsPerSample: 8, samplesPerPixel: 4,
                                         hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                                         bytesPerRow: 0, bitsPerPixel: 0) else { return nil }
        rep.size = image.size
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        image.draw(in: NSRect(origin: .zero, size: image.size))
        NSGraphicsContext.restoreGraphicsState()
        let data = rep.representation(using: .png, properties: [:])
        symbols[name] = data
        return data
    }

    nonisolated(unsafe) private static var symbols: [String: Data] = [:]

    /// An app's icon (an editor's, Finder's), as Finder draws it, with its clear margin cut
    /// away: apps leave margins of different sizes, and the header shows them side by side.
    private static func appIcon(_ path: String) -> Data? {
        guard path.hasSuffix(".app"), FileManager.default.fileExists(atPath: path) else { return nil }
        if let cached = symbols["app:" + path] { return cached }
        let size = 128
        guard let full = bitmap(size, size, { NSWorkspace.shared.icon(forFile: path).draw(in: NSRect(x: 0, y: 0, width: size, height: size)) })
        else { return nil }
        // The smallest square around everything not clear, centred on the drawing.
        var minX = size, minY = size, maxX = -1, maxY = -1
        for y in 0..<size {
            for x in 0..<size where (full.colorAt(x: x, y: y)?.alphaComponent ?? 0) > 0.05 {
                minX = min(minX, x); maxX = max(maxX, x); minY = min(minY, y); maxY = max(maxY, y)
            }
        }
        guard maxX >= minX, let image = full.cgImage else { return nil }
        let side = max(maxX - minX, maxY - minY) + 1
        let crop = CGRect(x: (minX + maxX + 1 - side) / 2, y: (minY + maxY + 1 - side) / 2, width: side, height: side)
        guard let cut = image.cropping(to: crop) else { return nil }
        let data = NSBitmapImageRep(cgImage: cut).representation(using: .png, properties: [:])
        symbols["app:" + path] = data
        return data
    }

    private static func bitmap(_ width: Int, _ height: Int, _ draw: () -> Void) -> NSBitmapImageRep? {
        guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height, bitsPerSample: 8,
                                         samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                                         bytesPerRow: 0, bitsPerPixel: 0) else { return nil }
        rep.size = NSSize(width: width, height: height)
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        draw()
        NSGraphicsContext.restoreGraphicsState()
        return rep
    }

    private func file(for url: URL) -> URL? {
        switch url.host() {
        case "app":
            guard let root else { return nil }
            let path = url.path().isEmpty || url.path() == "/" ? "/index.html" : url.path()
            let file = root.appending(path: String(path.dropFirst())).standardizedFileURL
            // Nothing outside Resources/Web.
            return file.path.hasPrefix(root.path + "/") ? file : nil
        case "file":
            // Images and audio only: a document can show a picture beside it, and the audio
            // player play its file, not read other files.
            let file = URL(filePath: url.path(percentEncoded: false)).standardizedFileURL
            guard let type = UTType(filenameExtension: file.pathExtension),
                  type.conforms(to: .image) || type.conforms(to: .audio) else { return nil }
            return file
        default:
            return nil
        }
    }
}
