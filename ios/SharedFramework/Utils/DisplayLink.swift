import QuartzCore

public final class DisplayLink {
    private var link: CADisplayLink?
    public var onFrame: ((Double) -> Void)?

    public init() {}

    public func start() {
        link?.invalidate()
        link = CADisplayLink(target: self, selector: #selector(tick(_:)))
        link?.add(to: .main, forMode: .common)
    }

    public func stop() {
        link?.invalidate()
        link = nil
    }

    @objc private func tick(_ dl: CADisplayLink) {
        onFrame?(dl.targetTimestamp - dl.timestamp)
    }

    deinit {
        link?.invalidate()
    }
}
