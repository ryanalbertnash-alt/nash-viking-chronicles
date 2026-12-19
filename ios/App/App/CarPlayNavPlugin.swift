import Foundation
import Capacitor
import CoreLocation

@objc(CarPlayNavPlugin)
public class CarPlayNavPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CarPlayNavPlugin"
    public let jsName = "CarPlayNav"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "publish", returnType: CAPPluginReturnPromise)
    ]

    @objc func publish(_ call: CAPPluginCall) {
        var next = CarPlayNavState()
        next.lat = call.getDouble("lat") ?? next.lat
        next.lng = call.getDouble("lng") ?? next.lng
        next.heading = call.getDouble("heading") ?? 0
        next.speed = call.getDouble("speed") ?? 0
        next.destination = call.getString("destination")
        next.destLat = call.getDouble("destLat")
        next.destLng = call.getDouble("destLng")
        next.nextSay = call.getString("nextSay")
        next.nextMeters = call.getDouble("nextMeters")
        next.etaMin = call.getDouble("etaMin")
        next.rerouting = call.getBool("rerouting") ?? false
        if let raw = call.getArray("route") {
            next.route = raw.compactMap { item in
                guard let pair = item as? [Any], pair.count >= 2 else { return nil }
                let lng = (pair[0] as? NSNumber)?.doubleValue ?? (pair[0] as? Double)
                let lat = (pair[1] as? NSNumber)?.doubleValue ?? (pair[1] as? Double)
                guard let lng, let lat else { return nil }
                return CLLocationCoordinate2D(latitude: lat, longitude: lng)
            }
        }
        DispatchQueue.main.async {
            CarPlayNavStore.shared.publish(next)
        }
        call.resolve()
    }
}
