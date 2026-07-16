import AudioToolbox
import AVFoundation
import SharedFramework

final class DrawSynthAudioUnit: AUAudioUnit {
    private let state: SynthState

    private lazy var _outputBusses: AUAudioUnitBusArray = {
        let format = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 2)!
        let bus = try! AUAudioUnitBus(format: format)
        return AUAudioUnitBusArray(audioUnit: self, busType: .output, busses: [bus])
    }()

    init(
        componentDescription: AudioComponentDescription,
        options: AudioComponentInstantiationOptions = [],
        state: SynthState
    ) throws {
        self.state = state
        try super.init(componentDescription: componentDescription, options: options)
    }

    override var outputBusses: AUAudioUnitBusArray { _outputBusses }

    override func allocateRenderResources() throws {
        try super.allocateRenderResources()
        let sr = outputBusses[0].format.sampleRate
        if sr > 0 {
            state.sampleRate = sr
        }
    }

    override var internalRenderBlock: AUInternalRenderBlock {
        let rs = self.state
        return { _, _, frameCount, _, outputData, realtimeEventListHead, _ in
            var eventPointer = realtimeEventListHead?.pointee
            while let event = eventPointer {
                if event.head.eventType == .MIDI {
                    let midi = event.MIDI
                    let status = midi.data.0 & 0xF0
                    let note = Int(midi.data.1)
                    let velocity = midi.data.2
                    if status == 0x90 && velocity > 0 {
                        SynthDSP.renderNoteOn(rs, midi: note)
                    }
                    if status == 0x80 || (status == 0x90 && velocity == 0) {
                        SynthDSP.renderNoteOff(rs, midi: note)
                    }
                    if status == 0xB0 && midi.data.1 == 123 {
                        SynthDSP.renderAllNotesOff(rs)
                    }
                }
                eventPointer = event.head.next?.pointee
            }

            let abl = UnsafeMutableAudioBufferListPointer(outputData)
            SynthDSP.process(state: rs, frameCount: Int(frameCount), bufferList: abl)
            return noErr
        }
    }
}
