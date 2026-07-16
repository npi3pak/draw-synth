import SwiftUI
import AVFoundation
import SharedFramework

@main
struct DrawSynthApp: App {
    @StateObject private var vm = SynthViewModel()

    init() {
        configureAudioSession()
    }

    var body: some Scene {
        WindowGroup {
            ContentView(vm: vm, isStandalone: true)
                .preferredColorScheme(.dark)
        }
    }

    private func configureAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setPreferredIOBufferDuration(0.005)
            try session.setActive(true)
        } catch {
            print("[AudioSession] setup failed: \(error)")
        }
    }
}
