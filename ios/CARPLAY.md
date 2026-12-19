# CarPlay for Nash's Viking Chronicles

CarPlay is navigation only. The car screen shows the map, the route, and the next maneuver. Battles, the shop, the village, and every other game screen stay on the iPhone. Apple does not allow games on CarPlay.

Spoken turns already come from the phone's navigation voice. When the phone is connected, CarPlay plays that app audio through the car speakers. The CarPlay scene shows the same maneuver text and distance.

## What Apple has to grant

Navigation apps need the CarPlay Maps entitlement:

`com.apple.developer.carplay-maps`

Apple grants this only after a request. Until then, do not add it to the signing entitlements. A missing grant makes the normal iPhone archive fail to sign.

Request it from the Apple Developer account that owns `com.nash.vikingchronicles`:

1. Open [CarPlay entitlement request](https://developer.apple.com/contact/carplay/).
2. Choose Navigation.
3. Use the app name Nash's Viking Chronicles and bundle id `com.nash.vikingchronicles`.
4. Say the CarPlay experience is turn-by-turn navigation only: the real road map, the route, the next maneuver, spoken directions, and reroute. Say battles, the shop, the village, and the rest of the game never appear on CarPlay. Say driving above a walking pace already locks the phone to navigation.
5. Wait for Apple's approval email before changing signing.

This later update must not change the build that is already Waiting for Review.

## What is already in the project

- `Info.plist` declares a `CPTemplateApplicationScene` named CarPlay Configuration.
- `AppDelegate` opens `CarPlaySceneDelegate` for the CarPlay scene role.
- `CarPlaySceneDelegate` shows a `CPMapTemplate` and a MapKit map with the route.
- The web app publishes destination, route, next turn, distance, ETA, and reroute through `CarPlayNavPlugin`.
- `UIApplicationSupportsMultipleScenes` is on so the phone and the car can both be open.
- The iPhone window still opens the same Capacitor game. No CarPlay entitlement is in the project, and `CODE_SIGN_ENTITLEMENTS` is unset, so the normal iPhone build signs as before.

## What changes after Apple grants the entitlement

1. In Certificates, Identifiers & Profiles, open the App ID `com.nash.vikingchronicles` and enable CarPlay Maps.
2. Create `ios/App/App/App.entitlements` containing `com.apple.developer.carplay-maps` set to true.
3. On the App target, set `CODE_SIGN_ENTITLEMENTS` to `App/App.entitlements` for Debug and Release.
4. Regenerate the provisioning profile so it includes the entitlement.
5. Archive a later build. Do not replace the build that is Waiting for Review.
6. In the CarPlay simulator, or in a car, confirm the car shows only the map, route, and maneuvers, and that spoken turns play through the car.

Until step 1 is done, leave signing unchanged.
