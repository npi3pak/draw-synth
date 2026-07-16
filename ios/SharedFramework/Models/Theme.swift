import SwiftUI

public enum Theme {
    public static let void = Color(hex: 0x0A0B0D)
    public static let panel = Color(hex: 0x101216)
    public static let panelLine = Color(hex: 0x1F232B)
    public static let accent = Color(hex: 0x56B6C2)
    public static let hot = Color(hex: 0xE5A94E)
    public static let muted = Color(hex: 0x8B93A1)
    public static let template = Color(hex: 0x262A33)
    public static let text = Color(hex: 0xD6DAE2)
}

public extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: opacity
        )
    }
}
