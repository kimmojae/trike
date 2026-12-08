import CoreServices
import Foundation

/// Watches the open items' folders with FSEvents, as editors do, and reports the paths that
/// changed in each, a moment after they settle.
@MainActor
final class FolderWatcher {
    /// Called with an open item's path and the paths that changed under what it watches.
    var onChange: ((_ item: String, _ paths: [String]) -> Void)?

    private final class Stream {
        let item: String
        let ref: FSEventStreamRef
        init(item: String, ref: FSEventStreamRef) {
            self.item = item
            self.ref = ref
        }
    }

    private var streams: [String: Stream] = [:]

    /// Watches each item's folder, a file's being the folder it is in, and stops watching
    /// the ones no longer open.
    func watch(_ items: [(path: String, folder: String)]) {
        let wanted = Dictionary(items.map { ($0.path, $0.folder) }, uniquingKeysWith: { first, _ in first })
        for (item, stream) in streams where wanted[item] == nil {
            stop(stream)
            streams[item] = nil
        }
        for (item, folder) in wanted where streams[item] == nil {
            streams[item] = start(item: item, folder: folder)
        }
    }

    private func start(item: String, folder: String) -> Stream? {
        let box = Unmanaged.passRetained(ItemBox(item: item, watcher: self))
        var context = FSEventStreamContext(version: 0, info: box.toOpaque(), retain: nil, release: { info in
            info.map { Unmanaged<ItemBox>.fromOpaque($0).release() }
        }, copyDescription: nil)
        let flags = UInt32(kFSEventStreamCreateFlagFileEvents | kFSEventStreamCreateFlagUseCFTypes | kFSEventStreamCreateFlagNoDefer)
        guard let ref = FSEventStreamCreate(nil, { _, info, count, paths, _, _ in
            guard let info else { return }
            let box = Unmanaged<ItemBox>.fromOpaque(info).takeUnretainedValue()
            let changed = (unsafeBitCast(paths, to: NSArray.self) as? [String] ?? []).prefix(count).map { $0 }
            MainActor.assumeIsolated { box.watcher?.onChange?(box.item, changed) }
        }, &context, [folder] as CFArray, FSEventStreamEventId(kFSEventStreamEventIdSinceNow), 0.3, flags)
        else {
            box.release()
            return nil
        }
        FSEventStreamSetDispatchQueue(ref, .main)
        FSEventStreamStart(ref)
        return Stream(item: item, ref: ref)
    }

    private func stop(_ stream: Stream) {
        FSEventStreamStop(stream.ref)
        FSEventStreamInvalidate(stream.ref)
        FSEventStreamRelease(stream.ref)
    }

    /// What a stream's callback needs: which item it watches, and whom to tell.
    private final class ItemBox {
        let item: String
        weak var watcher: FolderWatcher?
        init(item: String, watcher: FolderWatcher) {
            self.item = item
            self.watcher = watcher
        }
    }
}
