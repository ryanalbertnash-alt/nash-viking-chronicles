import UIKit
import CarPlay
import MapKit

/// CarPlay is navigation only. Battles, the shop, the village, and every other game screen stay off this scene.
class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate, CPMapTemplateDelegate {
    var interfaceController: CPInterfaceController?
    var carWindow: CPWindow?
    var mapTemplate: CPMapTemplate?
    var mapVC: CarPlayMapViewController?
    var session: CPNavigationSession?
    var tripKey = ""

    func templateApplicationScene(
        _ templateApplicationScene: CPTemplateApplicationScene,
        didConnect interfaceController: CPInterfaceController,
        to window: CPWindow
    ) {
        self.interfaceController = interfaceController
        self.carWindow = window
        let mapVC = CarPlayMapViewController()
        self.mapVC = mapVC
        window.rootViewController = mapVC

        let mapTemplate = CPMapTemplate()
        mapTemplate.mapDelegate = self
        self.mapTemplate = mapTemplate
        interfaceController.setRootTemplate(mapTemplate, animated: true, completion: nil)

        NotificationCenter.default.addObserver(self, selector: #selector(navUpdated), name: .carPlayNavUpdated, object: nil)
        refresh()
    }

    func templateApplicationScene(
        _ templateApplicationScene: CPTemplateApplicationScene,
        didDisconnect interfaceController: CPInterfaceController,
        from window: CPWindow
    ) {
        NotificationCenter.default.removeObserver(self)
        session?.cancelTrip()
        session = nil
        self.interfaceController = nil
        self.carWindow = nil
        self.mapTemplate = nil
        self.mapVC = nil
    }

    @objc private func navUpdated() {
        refresh()
    }

    private func refresh() {
        let state = CarPlayNavStore.shared.state
        mapVC?.apply(state)
        guard let mapTemplate else { return }

        if state.rerouting {
            session?.pauseTrip(for: .rerouting, description: "Finding the road again")
        }

        guard let destLat = state.destLat, let destLng = state.destLng, let destination = state.destination else {
            session?.cancelTrip()
            session = nil
            tripKey = ""
            mapTemplate.hideTripPreviews()
            return
        }

        let key = "\(destination):\(destLat):\(destLng):\(state.route.count)"
        if session == nil || tripKey != key {
            session?.cancelTrip()
            let origin = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: state.lat, longitude: state.lng)))
            origin.name = "Here"
            let dest = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: destLat, longitude: destLng)))
            dest.name = destination
            let choice = CPRouteChoice(summaryVariants: [destination], additionalInformationVariants: ["Turn-by-turn"], selectionSummaryVariants: [destination])
            let trip = CPTrip(origin: origin, destination: dest, routeChoices: [choice])
            session = mapTemplate.startNavigationSession(for: trip)
            tripKey = key
        }

        let say = state.nextSay ?? (state.rerouting ? "Finding the road again" : "Continue on the route")
        let maneuver = CPManeuver()
        maneuver.instructionVariants = [say]
        let meters = state.nextMeters ?? 0
        let eta = (state.etaMin ?? 1) * 60
        maneuver.initialTravelEstimates = CPTravelEstimates(
            distanceRemaining: Measurement(value: max(meters, 1), unit: UnitLength.meters),
            timeRemaining: eta
        )
        session?.upcomingManeuvers = [maneuver]
        // Spoken turns stay on the phone's navigation voice. CarPlay already plays that audio in the car.
    }
}
