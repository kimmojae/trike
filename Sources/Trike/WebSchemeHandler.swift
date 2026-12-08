import Foundation
import UniformTypeIdentifiers
import WebKit

/// Serves the built page from the app's `Resources/Web` as `trike://app/…`.
final class WebSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "trike"
    static let indexURL = URL(string: "trike://app/index.html")!

    private let root = Bundle.main.resourceURL?.appending(path: "Web", directoryHint: .isDirectory)
        .standardizedFileURL

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url, url.host() == "app", let root else {
            return task.didFailWithError(URLError(.badURL))
        }
        let path = url.path().isEmpty || url.path() == "/" ? "/index.html" : url.path()
        let file = root.appending(path: String(path.dropFirst())).standardizedFileURL
        // Nothing outside Resources/Web.
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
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
}
