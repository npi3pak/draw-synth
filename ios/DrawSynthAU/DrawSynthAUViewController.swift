import CoreAudioKit
import SwiftUI
import SharedFramework

final class AUHostedAudioEngine: AudioEngine {
    override func setup() {}
}

@MainActor
@objc public class DrawSynthAUViewController: AUViewController, AUAudioUnitFactory {
    private let auEngine = AUHostedAudioEngine()
    private var audioUnit: DrawSynthAudioUnit?
    private var vm: SynthViewModel?

    @objc public func createAudioUnit(
        with componentDescription: AudioComponentDescription
    ) throws -> AUAudioUnit {
        let au = try DrawSynthAudioUnit(
            componentDescription: componentDescription,
            options: [],
            state: auEngine.state
        )
        audioUnit = au
        return au
    }

    public override func viewDidLoad() {
        super.viewDidLoad()
        let model = SynthViewModel(audio: auEngine, store: StoreManager())
        vm = model

        let ui = ContentView(vm: model, isStandalone: false)
            .preferredColorScheme(.dark)
        let host = UIHostingController(rootView: ui)
        addChild(host)
        host.view.translatesAutoresizingMaskIntoConstraints = false
        host.view.backgroundColor = .black
        view.addSubview(host.view)
        NSLayoutConstraint.activate([
            host.view.topAnchor.constraint(equalTo: view.topAnchor),
            host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
        host.didMove(toParent: self)
    }
}
