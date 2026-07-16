import SwiftUI
import UIKit

public struct RecordingShareModal: View {
    let fileURL: URL?
    let onShare: () -> Void
    let onDiscard: () -> Void

    public init(fileURL: URL?, onShare: @escaping () -> Void, onDiscard: @escaping () -> Void) {
        self.fileURL = fileURL
        self.onShare = onShare
        self.onDiscard = onDiscard
    }

    private var fileName: String {
        fileURL?.lastPathComponent ?? "recording.wav"
    }

    public var body: some View {
        ZStack {
            Color.black.opacity(0.88)
                .ignoresSafeArea()
                .onTapGesture {}

            VStack(spacing: 0) {
                HStack {
                    HStack(spacing: 8) {
                        Circle()
                            .fill(Theme.accent)
                            .frame(width: 8, height: 8)
                        Text("SESSION CAPTURED")
                            .font(.system(size: 11, weight: .bold, design: .monospaced))
                            .tracking(2)
                            .foregroundColor(Theme.text)
                    }
                    Spacer()
                    Button(action: onDiscard) {
                        Image(systemName: "xmark")
                            .font(.system(size: 14, weight: .medium))
                            .foregroundColor(Theme.muted)
                            .frame(width: 36, height: 36)
                    }
                    .buttonStyle(.plain)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)

                Rectangle().fill(Theme.panelLine).frame(height: 1)

                VStack(spacing: 12) {
                    Text(fileName)
                        .font(.system(size: 10, design: .monospaced))
                        .foregroundColor(Theme.muted)
                        .lineLimit(1)
                        .truncationMode(.middle)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.void.opacity(0.6))
                        .overlay(
                            RoundedRectangle(cornerRadius: 3)
                                .stroke(Theme.panelLine, lineWidth: 1)
                        )

                    Button(action: onShare) {
                        HStack(spacing: 8) {
                            Image(systemName: "square.and.arrow.up")
                                .font(.system(size: 14, weight: .semibold))
                            Text("SHARE / SAVE")
                                .font(.system(size: 12, weight: .bold, design: .monospaced))
                                .tracking(2)
                        }
                        .foregroundColor(Theme.accent)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .overlay(
                            RoundedRectangle(cornerRadius: 4)
                                .stroke(Theme.accent, lineWidth: 1.5)
                        )
                        .shadow(color: Theme.accent.opacity(0.22), radius: 14)
                    }
                    .buttonStyle(.plain)

                    Button(action: onDiscard) {
                        Text("DISCARD")
                            .font(.system(size: 9, weight: .semibold, design: .monospaced))
                            .tracking(1.8)
                            .foregroundColor(Theme.muted)
                            .padding(.vertical, 4)
                    }
                    .buttonStyle(.plain)
                }
                .padding(.horizontal, 16)
                .padding(.top, 14)
                .padding(.bottom, 16)
            }
            .background(Theme.panel)
            .overlay(
                RoundedRectangle(cornerRadius: 6)
                    .stroke(Theme.panelLine, lineWidth: 1)
            )
            .frame(maxWidth: 380)
        }
    }
}

public struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]

    public init(items: [Any]) {
        self.items = items
    }

    public func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    public func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}
