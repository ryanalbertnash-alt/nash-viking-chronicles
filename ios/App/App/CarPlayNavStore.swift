import Foundation
import CoreLocation

extension Notification.Name {
    static let carPlayNavUpdated = Notification.Name("nash.carPlayNavUpdated")
}

struct CarPlayNavState {
    var lat: Double = 45.10243
    var lng: Double = -75.22892
    var heading: Double = 0
    var speed: Double = 0
    var destination: String?
    var destLat: Double?
    var destLng: Double?
    var route: [CLLocationCoordinate2D] = []
    var nextSay: String?
    var nextMeters: Double?
    var etaMin: Double?
    var rerouting: Bool = false
}

final class CarPlayNavStore {
    static let shared = CarPlayNavStore()
    private(set) var state = CarPlayNavState()

    func publish(_ next: CarPlayNavState) {
        state = next
        NotificationCenter.default.post(name: .carPlayNavUpdated, object: nil)
    }
}
