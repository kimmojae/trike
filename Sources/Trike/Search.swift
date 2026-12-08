import Foundation

/// ⌘⇧F: the lines of a folder's files that match a query, over the files ⌘P lists (so
/// ignored files stay out in a repo). Offsets are UTF-16, as JavaScript counts.
enum Search {
    struct Query: Sendable {
        let text: String
        let caseSensitive: Bool
        let wholeWord: Bool
        let regex: Bool
    }

    struct Line: Sendable {
        let line: Int
        /// The line as shown: leading space cut, long lines cut around the first match.
        let text: String
        let ranges: [[Int]]
        /// How many matches of the file come before this line's first, so the file can open
        /// at the same match.
        let index: Int

        var json: [String: Any] { ["line": line, "text": text, "ranges": ranges, "index": index] }
    }

    struct Result: Sendable {
        var files: [(path: String, lines: [Line])] = []
        var truncated = false
        var invalid = false

        var json: [String: Any] {
            ["files": files.map { ["path": $0.path, "lines": $0.lines.map(\.json)] },
             "truncated": truncated, "invalid": invalid]
        }
    }

    private static let maxMatches = 2_000
    private static let maxBytes = 1_000_000
    private static let shownLength = 200
    private static let before = 40

    /// Stops early when the task running it is cancelled, as a newer query replaces it.
    static func run(in folder: String, _ query: Query) -> Result {
        var result = Result()
        guard !query.text.isEmpty else { return result }
        var pattern = query.regex ? query.text : NSRegularExpression.escapedPattern(for: query.text)
        if query.wholeWord { pattern = "\\b(?:\(pattern))\\b" }
        guard let expression = try? NSRegularExpression(pattern: pattern, options: query.caseSensitive ? [] : [.caseInsensitive])
        else {
            result.invalid = true
            return result
        }

        var count = 0
        for relative in FileIndex.files(in: folder) {
            if Task.isCancelled || count >= maxMatches { break }
            let path = folder + "/" + relative
            guard let text = read(path) else { continue }
            var lines: [Line] = []
            var index = 0
            var number = 0
            text.enumerateLines { line, stop in
                number += 1
                let ns = line as NSString
                let found = expression.matches(in: line, range: NSRange(location: 0, length: ns.length))
                    .filter { $0.range.length > 0 }
                guard let first = found.first else { return }
                lines.append(shown(ns, found.map(\.range), first: first.range, line: number, index: index))
                index += found.count
                count += found.count
                if count >= maxMatches { stop = true }
            }
            if !lines.isEmpty { result.files.append((path, lines)) }
        }
        result.truncated = count >= maxMatches
        return result
    }

    private static func shown(_ line: NSString, _ ranges: [NSRange], first: NSRange, line number: Int, index: Int) -> Line {
        var start = 0
        while start < line.length, start < first.location, CharacterSet.whitespaces.contains(UnicodeScalar(line.character(at: start)) ?? " ") {
            start += 1
        }
        // A match far along a long line shows with a little of what comes before it.
        var cut = ""
        if first.location - start > before {
            start = line.rangeOfComposedCharacterSequence(at: first.location - before).location
            cut = "…"
        }
        var end = min(line.length, start + shownLength)
        if end < line.length { end = line.rangeOfComposedCharacterSequence(at: end).location }
        let text = cut + line.substring(with: NSRange(location: start, length: end - start))
        let shift = cut.utf16.count - start
        let kept = ranges.filter { $0.location < end }.map { [$0.location + shift, min($0.location + $0.length, end) + shift] }
        return Line(line: number, text: text, ranges: kept, index: index)
    }

    /// A text file's contents; nil for one too large, binary or not UTF-8.
    private static func read(_ path: String) -> String? {
        guard let size = try? FileManager.default.attributesOfItem(atPath: path)[.size] as? Int, size <= maxBytes,
              let data = FileManager.default.contents(atPath: path), !data.prefix(8_000).contains(0)
        else { return nil }
        return String(data: data, encoding: .utf8)
    }
}
