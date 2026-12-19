import UIKit
import MapKit

/// Navigation-only map for the CarPlay window. No battle, shop, village, or game HUD.
final class CarPlayMapViewController: UIViewController, MKMapViewDelegate {
    private let map = MKMapView()
    private var routeLine: MKPolyline?

    override func viewDidLoad() {
        super.viewDidLoad()
        map.delegate = self
        map.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(map)
        NSLayoutConstraint.activate([
            map.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            map.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            map.topAnchor.constraint(equalTo: view.topAnchor),
            map.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        map.showsUserLocation = false
        map.isRotateEnabled = false
        apply(CarPlayNavStore.shared.state)
    }

    func apply(_ state: CarPlayNavState) {
        let here = CLLocationCoordinate2D(latitude: state.lat, longitude: state.lng)
        map.removeAnnotations(map.annotations)
        let pin = MKPointAnnotation()
        pin.coordinate = here
        pin.title = "You"
        map.addAnnotation(pin)
        if let destLat = state.destLat, let destLng = state.destLng {
            let dest = MKPointAnnotation()
            dest.coordinate = CLLocationCoordinate2D(latitude: destLat, longitude: destLng)
            dest.title = state.destination ?? "Destination"
            map.addAnnotation(dest)
        }
        if let routeLine {
            map.removeOverlay(routeLine)
            self.routeLine = nil
        }
        if state.route.count >= 2 {
            let line = MKPolyline(coordinates: state.route, count: state.route.count)
            routeLine = line
            map.addOverlay(line)
            map.setVisibleMapRect(line.boundingMapRect, edgePadding: UIEdgeInsets(top: 40, left: 40, bottom: 40, right: 40), animated: false)
        } else {
            let region = MKCoordinateRegion(center: here, latitudinalMeters: 1800, longitudinalMeters: 1800)
            map.setRegion(region, animated: false)
        }
        map.camera.heading = state.heading
    }

    func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
        let renderer = MKPolylineRenderer(overlay: overlay)
        renderer.strokeColor = UIColor(red: 0.24, green: 0.55, blue: 0.99, alpha: 0.95)
        renderer.lineWidth = 6
        return renderer
    }
}
