/** Above walking pace. Guideline 1.4.5 treats faster motion as driving. */
export const WALKING_KMH = 15

/**
 * Stationary route preview pace. Kept under the lowest usual limit
 * (50 km/h in town) so a desk preview never depicts speeding.
 */
export const PREVIEW_KMH = 40

export function deviceIsDriving(kmh: number): boolean {
  return kmh > WALKING_KMH
}

/**
 * Battles, shop, and the game HUD stay locked while a stationary route
 * preview is animating, and while the phone itself is moving, unless a
 * passenger has confirmed on the full-screen safety modal.
 * A preview stays navigation-only even after that confirmation: the
 * preview is a simulated drive on screen, and ending it is what unlocks play.
 */
export function safetyLocked(input: { deviceKmh: number; passengerConfirmed: boolean; previewing: boolean }): boolean {
  if (input.previewing) return true
  return deviceIsDriving(input.deviceKmh) && !input.passengerConfirmed
}
