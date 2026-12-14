import Foundation

/// The apps Trike works with when the user turns them on in Settings. Trike is a viewer without
/// them: neither is used until switched on.
enum Integrations {
    private static let rexKey = "rexIntegration"
    private static let doopKey = "doopEnabled"
    private static let doopURLKey = "doopURL"

    /// Show in Rex: on in Settings, and Rex installed.
    static var rex: Bool { rexOn && RexSessions.tool != nil }

    static var rexOn: Bool {
        get { UserDefaults.standard.bool(forKey: rexKey) }
        set { UserDefaults.standard.set(newValue, forKey: rexKey) }
    }

    /// The Design button. Before the switch, an address set meant on.
    static var doopOn: Bool {
        get { UserDefaults.standard.object(forKey: doopKey) as? Bool ?? (doopURL != nil) }
        set { UserDefaults.standard.set(newValue, forKey: doopKey) }
    }

    /// Doop's address as typed in Settings, kept while Doop is off.
    static var doopURL: String? {
        get { UserDefaults.standard.string(forKey: doopURLKey) }
        set { UserDefaults.standard.set(newValue, forKey: doopURLKey) }
    }

    /// The address Design mode shows, or nil while Doop is off.
    static var doop: String? { doopOn ? doopURL : nil }
}
