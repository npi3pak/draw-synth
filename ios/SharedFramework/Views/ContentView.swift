import SwiftUI

public struct ContentView: View {
    @ObservedObject var vm: SynthViewModel
    let isStandalone: Bool

    public init(vm: SynthViewModel, isStandalone: Bool = true) {
        self.vm = vm
        self.isStandalone = isStandalone
    }

    private var pianoHeight: CGFloat {
        vm.expandedPanel == nil ? 92 : 44
    }

    public var body: some View {
        ZStack {
            Theme.void.ignoresSafeArea()

            VStack(spacing: 0) {
                if vm.expandedPanel == nil {
                    TopBarView(vm: vm, showsRecording: isStandalone)
                    Rectangle().fill(Theme.panelLine).frame(height: 1)
                }

                Group {
                    switch vm.expandedPanel {
                    case .wave:
                        WavePanelView(vm: vm)
                    case .mod:
                        ModPanelView(vm: vm)
                    case nil:
                        HStack(spacing: 0) {
                            WavePanelView(vm: vm)
                            Rectangle().fill(Theme.panelLine).frame(width: 1)
                            ModPanelView(vm: vm)
                        }
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)

                Rectangle().fill(Theme.panelLine).frame(height: 1)
                PianoView(vm: vm, compact: vm.expandedPanel != nil)
                    .frame(height: pianoHeight)
            }

            if vm.showRecordingModal {
                RecordingShareModal(
                    fileURL: vm.audio.recordedFileURL,
                    onShare: { vm.showShareSheet = true },
                    onDiscard: { vm.discardRecording() }
                )
            }
        }
        .preferredColorScheme(.dark)
        .persistentSystemOverlays(.hidden)
        .sheet(isPresented: $vm.showShareSheet, onDismiss: { vm.showRecordingModal = false }) {
            if let url = vm.audio.recordedFileURL {
                ShareSheet(items: [url])
            }
        }
        .onAppear {
            vm.setup()
        }
    }
}
