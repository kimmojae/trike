import Foundation

/// What `readFile` hands the page (`FileContent` in web/src/bridge.ts).
struct FileContent: Sendable {
    enum Kind: String, Sendable { case text, binary, tooLarge, folder, missing }

    let kind: Kind
    let size: Int
    var text: String?

    var json: [String: Any] {
        var out: [String: Any] = ["kind": kind.rawValue, "size": size]
        if let text { out["text"] = text }
        return out
    }
}

enum FileReader {
    /// Past this the page would choke on the text, let alone colour it.
    static let maxSize = 5 * 1024 * 1024

    static func read(_ path: String) -> FileContent {
        let url = URL(fileURLWithPath: path)
        guard let values = try? url.resourceValues(forKeys: [.isDirectoryKey, .fileSizeKey]) else {
            return FileContent(kind: .missing, size: 0)
        }
        if values.isDirectory == true { return FileContent(kind: .folder, size: 0) }
        let size = values.fileSize ?? 0
        if size > maxSize { return FileContent(kind: .tooLarge, size: size) }
        guard let data = try? Data(contentsOf: url) else { return FileContent(kind: .missing, size: size) }
        // A NUL byte near the start means it isn't text.
        if data.prefix(8000).contains(0) { return FileContent(kind: .binary, size: size) }
        let text = String(data: data, encoding: .utf8) ?? String(decoding: data, as: UTF8.self)
        return FileContent(kind: .text, size: size, text: text)
    }
}
