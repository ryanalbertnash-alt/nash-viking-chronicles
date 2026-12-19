/** CarPlay may show only navigation. Battles, shop, village, and the rest of the game stay on the phone. */
export const CARPLAY_NAV_SCREENS = ["map", "route", "maneuver"] as const

export type CarPlayNavState = {
  lat: number
  lng: number
  heading: number
  speed: number
  destination: string | null
  destLat: number | null
  destLng: number | null
  route: [number, number][]
  nextSay: string | null
  nextMeters: number | null
  etaMin: number | null
  rerouting: boolean
}

export function carPlayAllows(screen: string): boolean {
  return (CARPLAY_NAV_SCREENS as readonly string[]).includes(screen)
}

export function carPlaySnapshot(input: {
  lat: number
  lng: number
  heading: number
  speed: number
  destination?: string | null
  destLat?: number | null
  destLng?: number | null
  route?: [number, number][]
  nextSay?: string | null
  nextMeters?: number | null
  etaMin?: number | null
  rerouting?: boolean
}): CarPlayNavState {
  return {
    lat: input.lat,
    lng: input.lng,
    heading: input.heading,
    speed: input.speed,
    destination: input.destination ?? null,
    destLat: input.destLat ?? null,
    destLng: input.destLng ?? null,
    route: input.route ?? [],
    nextSay: input.nextSay ?? null,
    nextMeters: input.nextMeters ?? null,
    etaMin: input.etaMin ?? null,
    rerouting: Boolean(input.rerouting),
  }
}
