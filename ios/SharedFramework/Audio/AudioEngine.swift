import AVFoundation
import Foundation

@MainActor
open class AudioEngine: ObservableObject {
    @Published public private(set) var isReady = false
    @Published public private(set) var isRecording = false
    @Published public private(set) var recordedFileURL: URL?
    @Published public private(set) var loadError: String?

    public let state = SynthState()

    private let engine = AVAudioEngine()
    private var sourceNode: AVAudioSourceNode?
    private var mixerNode: AVAudioMixerNode?
    private var recordFile: AVAudioFile?

    public init() {}

    open func setup() {
        let mixer = AVAudioMixerNode()
        mixerNode = mixer
        engine.attach(mixer)

        let hwSampleRate = engine.outputNode.outputFormat(forBus: 0).sampleRate
        let sr = hwSampleRate > 0 ? hwSampleRate : 44100
        state.sampleRate = sr

        guard let format = AVAudioFormat(standardFormatWithSampleRate: sr, channels: 2) else {
            loadError = "Unsupported audio format"
            return
        }

        let rs = state
        let src = AVAudioSourceNode(format: format) { _, _, frameCount, audioBufferList -> OSStatus in
            let abl = UnsafeMutableAudioBufferListPointer(audioBufferList)
            SynthDSP.process(state: rs, frameCount: Int(frameCount), bufferList: abl)
            return noErr
        }
        sourceNode = src
        engine.attach(src)
        engine.connect(src, to: mixer, format: format)
        engine.connect(mixer, to: engine.outputNode, format: format)

        do {
            try engine.start()
            isReady = true
        } catch {
            loadError = "Audio engine failed to start: \(error.localizedDescription)"
        }
    }

    public func ensureRunning() {
        guard isReady, !engine.isRunning else { return }
        try? engine.start()
    }

    // MARK: — Note input

    public func noteOn(_ midi: Int) {
        ensureRunning()
        state.push(.noteOn(midi))
    }

    public func noteOff(_ midi: Int) {
        state.push(.noteOff(midi))
    }

    public func allNotesOff() {
        state.push(.allNotesOff)
    }

    // MARK: — Recording (mirrors vinyl-scratch tap pattern)

    public func startRecording() {
        guard isReady, !isRecording, let mixer = mixerNode else { return }
        let format = mixer.outputFormat(forBus: 0)
        let dir = FileManager.default.temporaryDirectory
        let dateStr = ISO8601DateFormatter().string(from: Date())
            .replacingOccurrences(of: ":", with: "-")
            .replacingOccurrences(of: "T", with: "_")
            .prefix(19)
        let fileURL = dir.appendingPathComponent("drawsynth_\(dateStr).wav")

        do {
            let settings: [String: Any] = [
                AVFormatIDKey: kAudioFormatLinearPCM,
                AVSampleRateKey: format.sampleRate,
                AVNumberOfChannelsKey: format.channelCount,
                AVLinearPCMBitDepthKey: 16,
                AVLinearPCMIsFloatKey: false,
                AVLinearPCMIsBigEndianKey: false,
                AVLinearPCMIsNonInterleaved: false,
            ]
            let file = try AVAudioFile(forWriting: fileURL, settings: settings)
            recordFile = file
            recordedFileURL = nil
            isRecording = true

            mixer.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
                do {
                    try file.write(from: buffer)
                } catch {
                    Task { @MainActor [weak self] in
                        self?.stopRecording()
                    }
                }
            }
        } catch {
            loadError = "Recording failed: \(error.localizedDescription)"
        }
    }

    public func stopRecording() {
        guard isRecording else { return }
        mixerNode?.removeTap(onBus: 0)
        if let file = recordFile {
            recordedFileURL = file.url
        }
        recordFile = nil
        isRecording = false
    }

    public func clearRecording() {
        if let url = recordedFileURL {
            try? FileManager.default.removeItem(at: url)
        }
        recordedFileURL = nil
    }
}
