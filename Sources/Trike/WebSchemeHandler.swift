import AppKit
import UniformTypeIdentifiers
import WebKit

/// Serves the built page from the app's `Resources/Web` as `trike://app/…`, images on disk
/// that Markdown documents show as `trike://file/<absolute path>`, and SF Symbols as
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
        } else if let file = file(for: url) {
            data = try? Data(contentsOf: file)
            mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? mime
        }
        guard let data else { return task.didFailWithError(URLError(.fileDoesNotExist)) }
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": mime,
            "Content-Length": "\(data.count)",
            // CSS masks load in CORS mode, and trike://symbol is another origin than the page.
            "Access-Control-Allow-Origin": "*",
        ])!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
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

    private func file(for url: URL) -> URL? {
        switch url.host() {
        case "app":
            guard let root else { return nil }
            let path = url.path().isEmpty || url.path() == "/" ? "/index.html" : url.path()
            let file = root.appending(path: String(path.dropFirst())).standardizedFileURL
            // Nothing outside Resources/Web.
            return file.path.hasPrefix(root.path + "/") ? file : nil
        case "file":
            // Images only: a document can show a picture beside it, not read other files.
            let file = URL(filePath: url.path(percentEncoded: false)).standardizedFileURL
            guard let type = UTType(filenameExtension: file.pathExtension), type.conforms(to: .image) else { return nil }
            return file
        default:
            return nil
        }
    }
}
