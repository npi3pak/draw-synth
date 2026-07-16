import StoreKit
import Foundation

@MainActor
public final class StoreManager: ObservableObject {
    public static let productID = "com.drawsynth.app.pro"
    private static let isProKey = "isPro"

    private let defaults: UserDefaults

    @Published public private(set) var isPro: Bool
    @Published public private(set) var proProduct: Product?
    @Published public private(set) var isPurchasing = false

    private var transactionListener: Task<Void, Never>?

    public init() {
        let ud = UserDefaults(suiteName: "group.com.drawsynth.app") ?? .standard
        self.defaults = ud
        self.isPro = ud.bool(forKey: Self.isProKey)
    }

    deinit {
        transactionListener?.cancel()
    }

    public func start() async {
        transactionListener = listenForTransactions()
        await loadProduct()
        await checkEntitlement()
    }

    private func loadProduct() async {
        guard let products = try? await Product.products(for: [Self.productID]) else { return }
        proProduct = products.first
    }

    public func purchase() async {
        guard let product = proProduct else { return }
        isPurchasing = true
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                let transaction = try checkVerified(verification)
                setProStatus(true)
                await transaction.finish()
            case .userCancelled, .pending:
                break
            @unknown default:
                break
            }
        } catch {
            print("[StoreManager] Purchase failed: \(error)")
        }
        isPurchasing = false
    }

    public func restorePurchases() async {
        isPurchasing = true
        try? await AppStore.sync()
        await checkEntitlement()
        isPurchasing = false
    }

    private func checkEntitlement() async {
        var found = false
        for await result in Transaction.currentEntitlements {
            if let transaction = try? checkVerified(result),
               transaction.productID == Self.productID {
                found = true
                break
            }
        }
        if found {
            setProStatus(true)
        }
    }

    private func listenForTransactions() -> Task<Void, Never> {
        Task.detached { [weak self] in
            for await result in Transaction.updates {
                if let transaction = try? self?.checkVerified(result) {
                    await self?.handleTransaction(transaction)
                    await transaction.finish()
                }
            }
        }
    }

    private func handleTransaction(_ transaction: StoreKit.Transaction) {
        if transaction.productID == Self.productID {
            let revoked = transaction.revocationDate != nil
            setProStatus(!revoked)
        }
    }

    private nonisolated func checkVerified<T>(_ result: VerificationResult<T>) throws -> T {
        switch result {
        case .verified(let value):
            return value
        case .unverified(_, let error):
            throw error
        }
    }

    private func setProStatus(_ value: Bool) {
        isPro = value
        defaults.set(value, forKey: Self.isProKey)
    }
}
