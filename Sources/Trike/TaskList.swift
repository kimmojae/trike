import Foundation

/// Ticks a task list item (`- [ ] …`) in a Markdown file, as a checkbox clicked in the preview
/// asks: the one line's `[ ]` becomes `[x]` or back, and nothing else in the file changes.
enum TaskList {
    /// A list item's marker, possibly inside block quotes, then its box.
    private static let item = try! NSRegularExpression(pattern: #"^([ \t>]*(?:[-*+]|\d{1,9}[.)])[ \t]+)\[[ xX]\]"#)

    /// Sets the box on line `line` (counting from 0) of `path`. Returns why it couldn't, such
    /// as the line no longer being a task because the file changed since it was shown.
    static func set(path: String, line: Int, checked: Bool) -> String? {
        let url = URL(filePath: path)
        guard let text = try? String(contentsOf: url, encoding: .utf8) else { return "Can’t read the file." }
        // Lines with their own endings, so \r\n and a missing last newline stay as they were. They
        // are split on the byte, as Swift counts \r\n as a single character.
        var lines: [Substring] = []
        var start = text.startIndex
        while start < text.endIndex {
            let end = text.utf8[start...].firstIndex(of: UInt8(ascii: "\n")).map { text.utf8.index(after: $0) } ?? text.endIndex
            lines.append(text[start..<end])
            start = end
        }
        guard lines.indices.contains(line) else { return "The file has changed." }
        let current = String(lines[line])
        let range = NSRange(current.startIndex..., in: current)
        guard let match = item.firstMatch(in: current, range: range),
              let prefix = Range(match.range(at: 1), in: current),
              let whole = Range(match.range, in: current) else { return "The file has changed." }
        let updated = current[prefix] + (checked ? "[x]" : "[ ]") + current[whole.upperBound...]
        lines[line] = Substring(updated)
        do {
            try lines.joined().write(to: url, atomically: true, encoding: .utf8)
            return nil
        } catch {
            return error.localizedDescription
        }
    }
}
