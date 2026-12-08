import Foundation
import UniformTypeIdentifiers
import WebKit

/// Serves the built page from the app's `Resources/Web` as `trike://app/…`, and images on
/// disk that Markdown documents show as `trike://file/<absolute path>`.
final class WebSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "trike"
    static let indexURL = URL(string: "trike://app/index.html")!

    private let root = Bundle.main.resourceURL?.appending(path: "Web", directoryHint: .isDirectory)
        .standardizedFileURL

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url, let file = file(for: url),
              let data = try? Data(contentsOf: file) else {
            return task.didFailWithError(URLError(.fileDoesNotExist))
        }
        let mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": mime, "Content-Length": "\(data.count)"])!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}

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
