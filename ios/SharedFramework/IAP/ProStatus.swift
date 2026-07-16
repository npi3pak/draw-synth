import Foundation

// Nothing is gated behind the purchase yet — the synth is fully unlocked.
// The flag is kept for parity with the vinyl-scratch architecture so gating
// can be introduced later without new plumbing.
public enum ProStatus {
    private static let isProKey = "isPro"
    private static let suiteName = "group.com.drawsynth.app"

    public static var isPro: Bool {
        let ud = UserDefaults(suiteName: suiteName)
        return ud?.bool(forKey: isProKey) ?? false
    }

    public static var everythingUnlocked: Bool { true }
}
