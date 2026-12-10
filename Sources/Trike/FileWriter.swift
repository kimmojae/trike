import Foundation

/// Saves a file edited in the page, the Markdown editor's. The page says what it last read or
/// wrote, and the file is written only while it still holds that, so an edit made meanwhile,
/// as an agent in Rex makes them, is never overwritten unseen.
enum FileWriter {
    enum Result {
        case saved
        /// The file holds something else now; the page shows it beside its own text.
        case changed(String)
        case failed(String)
    }

    /// Writes `text` to `path` if the file still holds `expected`; with `expected` nil it writes
    /// whatever the file holds (the user chose to keep their own text).
    static func write(path: String, text: String, expected: String?) -> Result {
        let url = URL(filePath: path)
        if let expected {
            let current = (try? String(contentsOf: url, encoding: .utf8)) ?? ""
            if current != expected { return .changed(current) }
        }
        do {
            try text.write(to: url, atomically: true, encoding: .utf8)
            return .saved
        } catch {
            return .failed(error.localizedDescription)
        }
    }
}
