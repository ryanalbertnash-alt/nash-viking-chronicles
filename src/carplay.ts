import { isNativeApp } from "@/native.ts"
import type { CarPlayNavState } from "@/shared/carplay.ts"

type Plugin = { publish?: (state: CarPlayNavState) => Promise<void> }

function plugin(): Plugin | undefined {
  return (window as unknown as { Capacitor?: { Plugins?: { CarPlayNav?: Plugin } } }).Capacitor?.Plugins?.CarPlayNav
}

/** Phone and website ignore this. The iOS CarPlay scene reads the last published route. */
export function publishCarPlayNav(state: CarPlayNavState) {
  if (!isNativeApp()) return
  void plugin()?.publish?.(state)?.catch(() => {})
}
