import UIKit

public enum Haptic {
    private static let impact = UIImpactFeedbackGenerator(style: .medium)
    private static let light = UIImpactFeedbackGenerator(style: .light)
    private static let selection = UISelectionFeedbackGenerator()

    public static func tap() { light.impactOccurred() }
    public static func press() { impact.impactOccurred() }
    public static func select() { selection.selectionChanged() }
}
