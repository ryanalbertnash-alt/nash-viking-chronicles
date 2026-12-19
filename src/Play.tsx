import { useEffect, useRef, useState } from "react"
import { Volume2, VolumeX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { playSfx, playSting, playVoice, setDrivingAudio, setMusicBattle, setMusicFaction, setMusicLevel, setMusicMuted, setMusicScene, unlockMusic } from "@/audio"
import { asset } from "@/art"
import { HallPanel, RoadsPanel, SagaPanel, Sheet, ShopPanel, TownPanel, WarbandPanel } from "@/Panels"
import { VillageView } from "@/Village"
import { TownScene, walkersFor } from "@/TownScene"
import { Tabletop } from "@/Tabletop"
import { Battle3D } from "@/Battle3D"
import { WarMap } from "@/WarMap"
import { LOCK_KMH, champions, itemById } from "@/shared/catalog.ts"
import { PREVIEW_KMH, safetyLocked } from "@/shared/safety.ts"
import { formatMeters, haversine, pointAlong, projectRoute, routeLength } from "@/shared/geo.ts"
import { driveRoutes, riverRoute } from "@/shared/routes.ts"
import type { BuildingId, PublicPlayer, PublicTown, Stance } from "@/shared/types.ts"
import type { VoiceCommand } from "@/shared/voice.ts"
import { nearestPost, postById, postSpeech, TRADING_POSTS } from "@/shared/posts.ts"
import { DRIVE_REPORTS, REPORT_INFO, REPORT_TYPES, reportDistance, reportSpeech } from "@/shared/reports.ts"
import type { NavPlan } from "@/shared/nav.ts"
import { matchName, parseCommand } from "@/shared/voice.ts"
import { apiUrl, isNativeApp } from "@/native.ts"
import { publishCarPlayNav } from "@/carplay.ts"
import { carPlaySnapshot } from "@/shared/carplay.ts"
import { useSession } from "@/session"
import { canListen, listenOnce, onCaption, setVoiceFaction, speak, startAmbient, unlockSpeech } from "@/speech"

type Sheet = null | { kind: "town" | "hall" | "warband" | "shop" | "saga" | "roads" | "report" | "post" | "village"; id?: string }
type Pending = { kind: "town" | "player"; id: string; action: "claim" | "attackTown" | "attackPlayer" }

export function Play() {
  const { you, world, feed, send, link, signOut } = useSession()
  if (!you || !world || !you.faction) return null
  return <Board you={you} world={world} feed={feed} send={send} link={link} signOut={signOut} />
}

function Board({
  you, world, feed, send, link, signOut,
}: {
  you: NonNullable<ReturnType<typeof useSession>["you"]>
  world: NonNullable<ReturnType<typeof useSession>["world"]>
  feed: ReturnType<typeof useSession>["feed"]
  send: ReturnType<typeof useSession>["send"]
  link: ReturnType<typeof useSession>["link"]
  signOut: () => void
}) {
  const [pos, setPos] = useState({ lat: you.lat, lng: you.lng, heading: you.heading || 0 })
  const [speed, setSpeed] = useState(0)
  const [passenger, setPassenger] = useState(false)
  const [passengerAsk, setPassengerAsk] = useState(false)
  const [preview, setPreview] = useState(false)
  const [follow, setFollow] = useState(true)
  const [muted, setMuted] = useState(false)
  const [caption, setCaption] = useState("Navigation is hands-free. Quests and battles unlock when you are parked.")
  const [sheet, setSheet] = useState<Sheet>(null)
  const [battle, setBattle] = useState<typeof feed.result>()
  const [pending, setPending] = useState<Pending | null>(null)
  const [hot, setHot] = useState(false)
  const [gps, setGps] = useState(false)
  const [routeId, setRouteId] = useState("heartland")
  const [scale, setScale] = useState(10)
  const [nav, setNav] = useState<NavPlan | null>(null)
  const [query, setQuery] = useState("")
  const [hits, setHits] = useState<{ name: string; lat: number; lng: number }[]>([])
  const [extraTowns, setExtraTowns] = useState<PublicTown[]>([])
  const [clock, setClock] = useState(Date.now())
  const [built, setBuilt] = useState<BuildingId | null>(null)
  const [flatBattle, setFlatBattle] = useState(false)
  const [townPeek, setTownPeek] = useState(true)
  const [level, setLevel] = useState(70)
  const [roadAlert, setRoadAlert] = useState("")
  const navRef = useRef<NavPlan | null>(null)
  navRef.current = nav
  const said = useRef(new Set<string>())
  const offRoute = useRef(0)
  const heldBattle = useRef<typeof feed.result>(undefined)
  const guideRef = useRef<(here: { lat: number; lng: number; heading: number }) => void>(() => {})
  const sim = useRef({ playing: false, distance: 0, dir: 1 as 1 | -1, stopped: new Set<string>(), ready: false })
  const previewRef = useRef(false)
  const deviceRef = useRef(0)
  const eyed = useRef(new Set<string>())
  const posRef = useRef(pos)
  posRef.current = pos
  const speedRef = useRef(0)
  const passRef = useRef(passenger)
  passRef.current = passenger
  const youRef = useRef(you)
  youRef.current = you
  const worldRef = useRef(world)
  worldRef.current = world
  const gpsRef = useRef(gps)
  gpsRef.current = gps
  const routeRef = useRef(routeId)
  routeRef.current = routeId
  const scaleRef = useRef(scale)
  const sendRef = useRef(send)
  sendRef.current = send
  const alertRef = useRef("")
  scaleRef.current = scale

  const route = driveRoutes.find((r) => r.id === routeId) ?? driveRoutes[0]
  const locked = safetyLocked({ deviceKmh: speed, passengerConfirmed: passenger, previewing: preview })
  const deviceDriving = speed > LOCK_KMH
  const mapTowns = [...world.towns, ...extraTowns.filter((t) => !world.towns.some((w) => w.id === t.id))]
  const nearest = nearestTown(pos, mapTowns)
  useEffect(() => { setTownPeek(true) }, [nearest?.id])
  const ahead = nextAhead(route.coordinates, sim.current.distance, sim.current.dir, world.towns)

  useEffect(() => {
    const id = window.setInterval(() => setClock(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    let settled = false
    const park = () => {
      if (settled) return
      settled = true
      const me = youRef.current
      const home = { lat: me.homeLat, lng: me.homeLng, heading: 0 }
      posRef.current = home
      speedRef.current = 0
      setPos(home)
      setSpeed(0)
      setFollow(true)
      speak(`Longhouse. The hearth is lit in ${me.homePlaceName ?? "Chesterville"}. Send the war band from here.`, true)
    }
    if (!navigator.geolocation) { park(); return }
    navigator.geolocation.getCurrentPosition(() => { settled = true }, park, { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 })
  }, [])

  useEffect(() => {
    setMusicScene(locked ? "march" : "village")
    setMusicBattle(!!battle && !locked)
  }, [locked, battle])

  useEffect(() => {
    const alongNow = nav ? projectRoute(nav.coords, pos.lat, pos.lng) : null
    const turn = nav && alongNow ? nav.steps.find((s) => s.at > alongNow.along + 30) : null
    const dest = nav?.steps.at(-1)
    const etaNow = nav && alongNow ? Math.max(1, Math.round((nav.seconds * Math.max(0, 1 - alongNow.along / Math.max(nav.meters, 1))) / 60)) : null
    publishCarPlayNav(carPlaySnapshot({
      lat: pos.lat,
      lng: pos.lng,
      heading: pos.heading,
      speed,
      destination: nav?.label ?? null,
      destLat: dest?.lat ?? null,
      destLng: dest?.lng ?? null,
      route: nav?.coords ?? [],
      nextSay: turn?.say ?? null,
      nextMeters: turn && alongNow ? Math.max(0, turn.at - alongNow.along) : null,
      etaMin: etaNow,
      rerouting: Boolean(nav && alongNow && alongNow.off > 140),
    }))
  }, [pos.lat, pos.lng, pos.heading, speed, nav])

  useEffect(() => {
    onCaption(setCaption)
    setVoiceFaction(you.faction)
    setMusicFaction(you.faction === "grog")
    unlockSpeech()
    unlockMusic()
    if (!sim.current.ready) {
      const here = posRef.current
      const best = driveRoutes
        .map((r) => ({ r, p: projectRoute(r.coordinates, here.lat, here.lng) }))
        .sort((a, b) => a.p.off - b.p.off)[0]
      if (best) {
        sim.current.ready = true
        sim.current.distance = best.p.along
        setRouteId(best.r.id)
      }
    }
    return startAmbient((text) => {
      const cmd = parseCommand(text, true)
      if (!cmd) return
      runRef.current(cmd)
    })
  }, [you.faction])

  useEffect(() => {
    if (!locked) {
      if (heldBattle.current) {
        const waiting = heldBattle.current
        heldBattle.current = undefined
        setBattle(waiting)
      }
      return
    }
    setSheet(null)
    setPending(null)
    setBattle((open) => {
      if (!open) return open
      heldBattle.current = open
      return undefined
    })
  }, [locked])

  useEffect(() => {
    if (deviceDriving) return
    if (!passenger && !passengerAsk) return
    const id = window.setTimeout(() => {
      setPassenger(false)
      setPassengerAsk(false)
    }, 4000)
    return () => window.clearTimeout(id)
  }, [deviceDriving, passenger, passengerAsk])

  const seenFeed = useRef(0)
  useEffect(() => {
    if (feed.n === seenFeed.current) return
    seenFeed.current = feed.n
    const text = feed.result?.summary || feed.error || feed.event?.speech
    if (!text) return
    setCaption(text)
    const result = feed.result
    if (result) {
      if (previewRef.current || (deviceRef.current > LOCK_KMH && !passRef.current)) {
        heldBattle.current = result
        return
      }
      setMusicBattle(true)
      playSfx("horn")
      if (youRef.current.faction === "grog") playSfx("roar")
      const lead = youRef.current.warband[0]
      if (lead) void playVoice(lead, "cry")
      setBattle(result)
      return
    }
    const joined = champions.find((c) => text.startsWith(c.name) && text.includes("joins"))
    if (joined) {
      void playVoice(joined.id, "recruit")
      return
    }
    if (/draught|poultice|mends/i.test(text)) playSfx("drink")
    if (/longship|turns for/i.test(text)) playSfx("oars")
    if (/gold/i.test(text)) playSfx("coins")
    speak(text, true)
  }, [feed])

  useEffect(() => {
    let last = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      const dt = Math.min(0.4, (now - last) / 1000)
      last = now
      if (gpsRef.current || !sim.current.playing) return
      const roadCoords = navRef.current?.coords ?? (driveRoutes.find((r) => r.id === routeRef.current) ?? driveRoutes[0]).coordinates
      const len = routeLength(roadCoords)
      sim.current.distance += (PREVIEW_KMH / 3.6) * dt * scaleRef.current * sim.current.dir
      if (sim.current.distance >= len - 25 || sim.current.distance <= 20) {
        sim.current.playing = false
        previewRef.current = false
        setPreview(false)
        speedRef.current = 0
        deviceRef.current = 0
        setSpeed(0)
        setDrivingAudio(false)
        speak(navRef.current ? `Parked. You have arrived at ${navRef.current.label}. Battles and quests are open.` : "Preview ended. You are parked. Battles and quests are open.", true)
        if (navRef.current) setNav(null)
        return
      }
      const p = pointAlong(roadCoords, sim.current.distance)
      const heading = sim.current.dir === 1 ? p.heading : (p.heading + 180) % 360
      const next = { lat: p.lat, lng: p.lng, heading }
      posRef.current = next
      speedRef.current = 0
      deviceRef.current = 0
      setPos(next)
      setDrivingAudio(true)
      guideRef.current(next)
      for (const town of worldRef.current.towns) {
        const dist = haversine(next, town)
        if (dist < 680 && !sim.current.stopped.has(town.id)) {
          sim.current.stopped.add(town.id)
          sim.current.playing = false
          previewRef.current = false
          setPreview(false)
          speedRef.current = 0
          deviceRef.current = 0
          setSpeed(0)
          setDrivingAudio(false)
          setPos(next)
          const holder = town.ownerName ? `${town.ownerName} holds it.` : "It is unclaimed."
          const who = town.guardianName && town.guardianFree ? ` ${town.guardianName} is here.` : ""
          speak(`Parked in ${town.name}. ${holder}${who} Battles and quests are open.`, true)
          if (!eyed.current.has(town.id)) { eyed.current.add(town.id); send({ t: "do", action: "sight", townId: town.id }) }
          setSheet({ kind: "town", id: town.id })
        }
        if (dist > 1300) sim.current.stopped.delete(town.id)
      }
    }, 120)
    const ping = window.setInterval(() => {
      const p = posRef.current
      send({ t: "pos", lat: p.lat, lng: p.lng, heading: p.heading, speed: speedRef.current })
    }, 1000)
    return () => { window.clearInterval(id); window.clearInterval(ping) }
  }, [send])

  useEffect(() => {
    const near = worldRef.current.towns.find((town) => haversine(posRef.current, town) < 800)
    if (!near || eyed.current.has(near.id)) return
    eyed.current.add(near.id)
    send({ t: "do", action: "sight", townId: near.id })
  }, [send])

  useEffect(() => {
    if (!gps) return
    const watch = navigator.geolocation?.watchPosition((fix) => {
      const prev = posRef.current
      const heading = fix.coords.heading ?? bearingFrom(prev, { lat: fix.coords.latitude, lng: fix.coords.longitude })
      const kph = Math.max(0, (fix.coords.speed ?? 0) * 3.6)
      const next = { lat: fix.coords.latitude, lng: fix.coords.longitude, heading }
      posRef.current = next
      deviceRef.current = kph
      speedRef.current = kph
      setPos(next)
      setSpeed(kph)
      setDrivingAudio(kph > LOCK_KMH)
      guideRef.current(next)
    }, () => speak("The phone lost the road.", true), { enableHighAccuracy: true, maximumAge: 2000 })
    return () => { if (watch != null) navigator.geolocation.clearWatch(watch) }
  }, [gps])

  function hold() {
    if (deviceRef.current > LOCK_KMH) {
      speak("Keep your eyes on the road. Navigation stays on until the car is stopped.", true)
      return
    }
    sim.current.playing = false
    previewRef.current = false
    setPreview(false)
    speedRef.current = 0
    deviceRef.current = 0
    setSpeed(0)
    setDrivingAudio(false)
    speak("Preview ended. You are parked. Battles and quests are open.", true)
  }
  function ride() {
    if (gps || deviceRef.current > LOCK_KMH) { speak("You are already on the real road. Navigation stays on.", true); return }
    for (const town of worldRef.current.towns) {
      if (haversine(posRef.current, town) < 900) sim.current.stopped.add(town.id)
    }
    const road = driveRoutes.find((r) => r.id === routeRef.current) ?? driveRoutes[0]
    const proj = projectRoute(road.coordinates, posRef.current.lat, posRef.current.lng)
    if (proj.off > 6000) { speak("That road does not reach your hall. Pick another.", true); return }
    sim.current.distance = proj.along
    sim.current.playing = true
    previewRef.current = true
    setPreview(true)
    speedRef.current = 0
    deviceRef.current = 0
    setSpeed(0)
    setFollow(true)
    setSheet(null)
    const next = { lat: proj.lat, lng: proj.lng, heading: proj.heading }
    posRef.current = next
    setPos(next)
    setDrivingAudio(true)
    speak(`${road.name}. Stationary preview. The phone is not moving.`, true)
  }

  function launch(pendingHit: Pending, stance: Stance) {
    setPending(null)
    if (pendingHit.action === "attackPlayer") send({ t: "do", action: "attackPlayer", playerId: pendingHit.id, stance })
    else send({ t: "do", action: pendingHit.action, townId: pendingHit.id, stance })
  }

  function navOnly() {
    return previewRef.current || (deviceRef.current > LOCK_KMH && !passRef.current)
  }

  function consider(next: Pending) {
    if (navOnly()) {
      speak("Parked or passenger only. Battles stay locked while the car is moving.", true)
      return
    }
    setPending(next)
  }

  guideRef.current = (here) => {
    const plan = navRef.current
    const reports = worldRef.current.reports
    const proj = plan ? projectRoute(plan.coords, here.lat, here.lng) : null
    if (plan && proj) {
      if (proj.off > 140) {
        offRoute.current += 1
        if (offRoute.current === 10) {
          offRoute.current = 0
          void followNav(plan.label, plan.steps.at(-1)?.lat ?? here.lat, plan.steps.at(-1)?.lng ?? here.lng)
          speak("You left the road. Finding it again.", true)
        }
      } else offRoute.current = 0
      const next = plan.steps.find((s) => s.at > proj.along + 30)
      if (next) {
        const dist = next.at - proj.along
        if (dist < 800 && dist > 140 && !said.current.has(`${next.at}:far`)) {
          said.current.add(`${next.at}:far`)
          speak(`${next.say} In ${formatMeters(dist)}.`, true)
        }
        if (dist <= 70 && !said.current.has(`${next.at}:now`)) {
          said.current.add(`${next.at}:now`)
          speak(next.say, true)
        }
      }
    }
    for (const report of reports) {
      let dist = haversine(here, report)
      if (plan && proj) {
        const mark = projectRoute(plan.coords, report.lat, report.lng)
        const ahead = mark.along - proj.along
        if (mark.off > 70 || ahead < 40 || ahead > 900) continue
        dist = ahead
      } else {
        if (dist > 900 || dist < 40) continue
        const face = bearingFrom(here, report)
        let delta = Math.abs(face - here.heading) % 360
        if (delta > 180) delta = 360 - delta
        if (delta > 70) continue
      }
      const info = REPORT_INFO[report.type]
      const line = `${info.title} · ${info.label} · ${reportDistance(dist)}`
      if (alertRef.current !== line) {
        alertRef.current = line
        setRoadAlert(line)
      }
      if (said.current.has(report.id)) continue
      said.current.add(report.id)
      speak(reportSpeech(report.type, dist), true)
    }
    if (!reports.some((report) => approachingReport(here, report, plan, proj))) {
      if (alertRef.current) {
        alertRef.current = ""
        setRoadAlert("")
      }
    }
    for (const post of TRADING_POSTS) {
      let dist = haversine(here, post)
      if (plan && proj) {
        const mark = projectRoute(plan.coords, post.lat, post.lng)
        const ahead = mark.along - proj.along
        if (mark.off > 80 || ahead < 80 || ahead > 900) continue
        dist = ahead
      } else {
        if (dist > 900 || dist < 80) continue
        const face = bearingFrom(here, post)
        let delta = Math.abs(face - here.heading) % 360
        if (delta > 180) delta = 360 - delta
        if (delta > 70) continue
      }
      if (said.current.has(post.id)) continue
      said.current.add(post.id)
      speak(postSpeech(dist), true)
    }
  }

  async function beginNav(target: string) {
    const res = await fetch(apiUrl(`/api/geocode?q=${encodeURIComponent(target)}`))
    const places = (await res.json()) as { name: string; lat: number; lng: number }[]
    const place = places[0]
    if (!place) { speak(`I cannot find ${target}.`, true); return }
    await followNav(place.name, place.lat, place.lng)
  }

  async function followNav(label: string, lat: number, lng: number) {
    const here = posRef.current
    const res = await fetch(apiUrl(`/api/route?flat=${here.lat}&flng=${here.lng}&tlat=${lat}&tlng=${lng}&label=${encodeURIComponent(label)}`))
    if (!res.ok) { speak("The road-finder did not answer.", true); return }
    const plan = (await res.json()) as NavPlan
    setHits([])
    said.current.clear()
    for (const town of worldRef.current.towns) {
      if (haversine(here, town) < 900) sim.current.stopped.add(town.id)
    }
    setNav(plan)
    const proj = projectRoute(plan.coords, here.lat, here.lng)
    sim.current.distance = proj.along
    sim.current.dir = 1
    speak(`${label}. ${formatMeters(plan.meters)}. About ${Math.max(1, Math.round(plan.seconds / 60))} minutes.`, true)
    if (!gpsRef.current && deviceRef.current <= LOCK_KMH) {
      sim.current.playing = true
      previewRef.current = true
      setPreview(true)
      speedRef.current = 0
      deviceRef.current = 0
      setSpeed(0)
      setFollow(true)
      setSheet(null)
      speak("Stationary preview. The phone is not moving.", true)
    }
  }

  const runRef = useRef<(cmd: VoiceCommand) => void>(() => {})
  runRef.current = (cmd) => {
    const me = youRef.current
    const map = worldRef.current
    const here = posRef.current
    const driving = navOnly()
    if (driving && cmd.type !== "wake" && cmd.type !== "hold" && cmd.type !== "navigate" && cmd.type !== "road" && cmd.type !== "confirm" && cmd.type !== "mute" && cmd.type !== "unmute" && cmd.type !== "center" && cmd.type !== "passenger" && cmd.type !== "turn" && cmd.type !== "unknown") {
      speak("Parked or passenger only. Keep your eyes on the road. Navigation stays on.", true)
      return
    }
    if (cmd.type === "restock") {
      send({ t: "do", action: "restock" })
      return
    }
    if (cmd.type === "road") {
      send({ t: "do", action: "report", kind: cmd.kind })
      return
    }
    if (cmd.type === "confirm") {
      const nearestMark = [...map.reports].sort((a, b) => haversine(here, a) - haversine(here, b))[0]
      if (!nearestMark) { speak("No road mark is close.", true); return }
      send({ t: "do", action: "confirm", reportId: nearestMark.id, still: cmd.still })
      return
    }
    if (cmd.type === "navigate") {
      void beginNav(cmd.target)
      return
    }
    if (cmd.type === "wake") { speak(driving ? "Navigation is listening." : "Valhalla listens.", true); return }
    if (cmd.type === "unknown") {
      speak(driving ? "Navigation only. Say a destination, or a road report such as police or construction." : "Say attack, recruit, claim town, status, heal, or raid.", true)
      return
    }
    if (cmd.type === "passenger") {
      if (!cmd.on) {
        setPassenger(false)
        setPassengerAsk(false)
        speak("Passenger mode off. Navigation only.", true)
        return
      }
      if (deviceRef.current <= LOCK_KMH) {
        speak("The phone is stopped. You can play. Passenger confirmation is for a moving car.", true)
        return
      }
      setPassengerAsk(true)
      speak("Do not play while driving. Confirm on the screen if you are a passenger.", true)
      return
    }
    if (cmd.type === "hold") { hold(); return }
    if (cmd.type === "ride") { ride(); return }
    if (cmd.type === "turn") {
      sim.current.dir = sim.current.dir === 1 ? -1 : 1
      speak(sim.current.dir === 1 ? "Forward again." : "Turning the warband around.", true)
      return
    }
    if (cmd.type === "mute") { setMuted(true); setMusicMuted(true); return }
    if (cmd.type === "unmute") { setMuted(false); setMusicMuted(false); speak("The drums are back.", true); return }
    if (cmd.type === "center") { setFollow(true); return }
    if (cmd.type === "status") {
      const town = nearestTown(here, map.towns)
      const dist = town ? formatMeters(haversine(here, town)) : "nowhere"
      const marching = me.champions.filter((c) => me.warband.includes(c.id)).map((c) => c.name).join(", ")
      speak(`${me.name}, ${me.faction === "viking" ? "Nash clan" : "Grogs"}. ${me.gold} gold. ${me.np} Nash Points. Marching: ${marching || "no one"}. ${town ? `${town.name} is ${dist}. ${town.ownerName ? town.ownerName + " holds it." : "It is unclaimed."}` : ""} Towns held: ${me.townIds.length}.`, true)
      return
    }
    if (cmd.type === "warband") {
      const lines = me.champions.filter((c) => me.warband.includes(c.id)).map((c) => `${c.name}, level ${c.level}, ${c.hp} health`)
      speak(lines.join(". ") || "The hall is empty.", true)
      return
    }
    if (cmd.type === "shop" || cmd.type === "board") {
      setSheet({ kind: cmd.type === "shop" ? "shop" : "saga" })
      return
    }
    if (cmd.type === "build") { send({ t: "do", action: "build", part: cmd.part }); return }
    if (cmd.type === "raise") { send({ t: "do", action: "raise", cls: cmd.cls }); return }
    if (cmd.type === "craft") { send({ t: "do", action: "craft", key: cmd.key }); return }
    if (cmd.type === "rest") { send({ t: "do", action: "rest" }); return }
    if (cmd.type === "heal") {
      const potion = me.inventory.map((s) => itemById(s.id)).filter((i) => i && i.kind === "potion").sort((a, b) => (b?.heal ?? 0) - (a?.heal ?? 0))[0]
      if (!potion) speak("No draughts in the satchel.", true)
      else send({ t: "do", action: "potion", itemId: potion.id })
      return
    }
    if (cmd.type === "recruit" || cmd.type === "claim") {
      const town = nearestTown(here, map.towns)
      if (!town) return
      const dist = haversine(here, town)
      if (dist > 1000) { speak(`${town.name} is ${formatMeters(dist)} off.`, true); return }
      if (cmd.type === "recruit") send({ t: "do", action: "recruit", townId: town.id })
      else if (town.ownerId && town.ownerId !== me.id) consider({ kind: "town", id: town.id, action: "attackTown" })
      else send({ t: "do", action: "claim", townId: town.id, stance: "smash" })
      return
    }
    if (cmd.type === "raid") {
      const town = cmd.target ? matchName(cmd.target, map.towns.filter((t) => t.shore)) : undefined
      send({ t: "do", action: "raid", townId: town?.id })
      return
    }
    if (cmd.type === "attack") {
      const hit = resolveAttack(cmd.target, here, map.towns, map.players, me.id)
      if (!hit) { speak("Nobody is close enough to fight.", true); return }
      if (cmd.stance && cmd.stance !== "smash") { launch({ ...hit, action: hit.kind === "player" ? "attackPlayer" : "attackTown" }, cmd.stance); return }
      consider({ kind: hit.kind, id: hit.id, action: hit.kind === "player" ? "attackPlayer" : hit.owner ? "attackTown" : "claim" })
    }
  }

  async function pushTalk() {
    if (navOnly()) {
      speak("Navigation only while the car is moving. Park to use the screen.", true)
      return
    }
    setHot(true)
    const heard = await listenOnce()
    setHot(false)
    if (!heard) {
      speak(canListen() ? "Valhalla did not catch that." : "This browser cannot hear you. Park, or confirm you are a passenger, then tap.", true)
      return
    }
    setCaption(heard)
    const cmd = parseCommand(heard, false)
    if (!cmd || cmd.type === "unknown") speak(`I heard ${heard}. Say attack, claim, police, construction, or navigate to a town.`, true)
    else runRef.current(cmd)
  }

  const town = sheet?.kind === "town" ? mapTowns.find((t) => t.id === sheet.id) : undefined
  const person = sheet?.kind === "hall" ? world.players.find((p) => p.id === sheet.id) : undefined
  const along = nav ? projectRoute(nav.coords, pos.lat, pos.lng) : null
  const nextTurn = nav && along ? nav.steps.find((s) => s.at > along.along + 30) : null
  const eta = nav && along ? Math.max(1, Math.round((nav.seconds * Math.max(0, 1 - along.along / Math.max(nav.meters, 1))) / 60)) : null
  const nearPost = nearestPost(pos, 180)
  const townBanner = townOnRoute(pos, nav, mapTowns, speed)
  const post = sheet?.kind === "post" && sheet.id ? postById(sheet.id) : undefined
  const objective = !you.townIds.length
    ? `Claim ${nearest?.name ?? "the town you stand in"}.`
    : you.hall < 1
      ? "Raise the Great Hall."
      : you.champions.length < 2
        ? "Recruit a champion in the next village."
        : "Take a rival town, or raid the shore."

  return (
    <main className="game">
      <WarMap
        you={you}
        world={world}
        places={extraTowns}
        pos={pos}
        follow={follow}
        moving={preview || speed > 5}
        speed={preview ? PREVIEW_KMH : speed}
        onPlaces={setExtraTowns}
        route={nav?.coords ?? route.coordinates}
        river={riverRoute}
        locked={locked}
        onTown={(id) => setSheet({ kind: "town", id })}
        onHall={(id) => setSheet({ kind: "hall", id })}
        onReport={(id) => setSheet({ kind: "report", id })}
        onPost={(id) => setSheet({ kind: "post", id })}
        onFree={() => setFollow(false)}
      />
      <div className={`hud ${locked ? "driving" : ""}`}>
        {locked ? (
          <div className="topbar slim-drive">
            {link !== "live" && <div className="banner link-down">Reconnecting to the saga.</div>}
            <div className="banner safety-lock">
              {preview && !deviceDriving
                ? "Stationary preview. The phone is not moving. This is not a live drive. End the preview to play."
                : "Parked or Passenger Only — Keep your eyes on the road. Battles & quests unlock when stopped."}
            </div>
            <div className="banner drive-turn">
              <b>{roadAlert || nextTurn?.say || (nav ? "On the route" : "Navigation")}</b>
              {!roadAlert && nextTurn && <span>{` · ${formatMeters(Math.max(0, nextTurn.at - (along?.along ?? 0)))}`}</span>}
            </div>
          </div>
        ) : (
        <div className="topbar">
          <div className="top-row">
            <div className="who">
              <strong>{you.name}</strong>
              <span>{you.faction === "viking" ? "Nash clan" : "Grogs"} · {world.towns.filter((t) => t.ownerFaction === "viking").length} towns to {world.towns.filter((t) => t.ownerFaction === "grog").length}</span>
            </div>
            <div className="purse">
              <div><span>Gold</span><br /><b>{you.gold}</b></div>
              <div><span>NP</span><br /><b>{you.np}</b></div>
              <label className="fine">
                Volume
                <input className="volume" type="range" min={0} max={100} value={level} aria-label="Volume" onChange={(e) => { const n = Number(e.target.value); setLevel(n); setMusicLevel(n / 100); if (n === 0) { setMuted(true); setMusicMuted(true) } else if (muted) { setMuted(false); setMusicMuted(false) } }} />
              </label>
              <Button variant="ghost" size="icon" aria-label={muted ? "Unmute" : "Mute"} onClick={() => { const next = !muted; setMuted(next); setMusicMuted(next) }}>
                {muted ? <VolumeX /> : <Volume2 />}
              </Button>
            </div>
          </div>
          <div className="drive-row">
            {gps && (
              <div className="speed-block">
                <strong>{Math.round(speed)}</strong>
                <em>km/h</em>
              </div>
            )}
            <div className="next-town">
              {speed > 5 && ahead ? (
                <>
                  <b>{ahead.town.name}</b>
                  <span>{formatMeters(ahead.ahead)} · {ahead.town.ownerName ?? "unclaimed"}</span>
                </>
              ) : (
                <>
                  <b>{nearest ? nearest.name : route.name}</b>
                  <span>{nearest ? `${formatMeters(haversine(pos, nearest))} · ${objective}` : route.name}</span>
                </>
              )}
            </div>
          </div>
          {link !== "live" && <div className="banner link-down">Reconnecting to the saga.</div>}
          {!nav && <form className="dest-search" onSubmit={(e) => {
            e.preventDefault()
            void fetch(apiUrl(`/api/geocode?q=${encodeURIComponent(query)}`)).then((r) => r.json()).then((rows) => {
              const list = (rows as { name: string; lat: number; lng: number }[]).slice(0, 4)
              if (!list.length) { setHits([]); speak(`I cannot find ${query}.`, true); return }
              if (list.length === 1) { setHits([]); void followNav(list[0].name, list[0].lat, list[0].lng); return }
              setHits(list)
            })
          }}>
            <input aria-label="Destination" placeholder="Where to?" value={query} onChange={(e) => setQuery(e.target.value)} />
            <Button type="submit" size="sm">Go</Button>
          </form>}
          {nav && (
            <button type="button" className="change-dest" onClick={() => { setNav(null); setHits([]) }}>Change destination</button>
          )}
          {hits.length > 1 && (
            <div className="dest-hits">
              {hits.map((hit) => (
                <button type="button" key={`${hit.name}:${hit.lat}`} onClick={() => { setHits([]); setQuery(hit.name); void followNav(hit.name, hit.lat, hit.lng) }}>{hit.name}</button>
              ))}
            </div>
          )}
          {nextTurn && (
            <div className="banner">
              <b>{nextTurn.say}</b>
              <span> · {formatMeters(Math.max(0, nextTurn.at - (along?.along ?? 0)))}{eta != null ? ` · ETA ${eta} min` : ""}{nav ? ` · ${nav.label}` : ""}</span>
            </div>
          )}
          {roadAlert && <div className="banner slim">{roadAlert}</div>}
          {townBanner && !deviceDriving && <div className="banner slim">{townBanner.name} · {formatMeters(townBanner.ahead)}</div>}
          {!locked && you.marches.length > 0 && (
            <div className="banner">
              {you.marches.map((m) => <span key={m.id}>{m.kind} · {m.label} · {Math.max(0, Math.ceil((m.arriveAt - clock) / 1000))}s </span>)}
            </div>
          )}
        </div>
        )}

        <div />

        <div className="bottom">
          {!locked && caption && <p className="caption" aria-live="polite">{caption}</p>}
          {!locked && nearest && haversine(pos, nearest) < 900 && sheet?.kind !== "town" && !battle && !townPeek && (
            <div className="arrival">
              <h2>{nearest.name}</h2>
              <p className="muted" style={{ marginTop: 0 }}>{nearest.ownerId === you.id ? "Yours." : nearest.ownerName ? `${nearest.ownerName} holds it.` : "Unclaimed."}</p>
              <div className="row">
                <Button onClick={() => setTownPeek(true)}>See the town</Button>
                <Button variant="outline" onClick={() => setSheet({ kind: "town", id: nearest.id })}>{nearest.ownerId && nearest.ownerId !== you.id ? "Besiege" : "Enter"}</Button>
              </div>
            </div>
          )}
          {!locked && nearPost && !(nearest && haversine(pos, nearest) < 900) && !battle && (
            <div className="arrival">
              <h2>{nearPost.post.title}</h2>
              <p className="muted" style={{ marginTop: 0 }}>{nearPost.post.brand}, {nearPost.post.place}. Gas station. Restock the warband for 12 gold.</p>
              <Button onClick={() => send({ t: "do", action: "restock" })}>Restock</Button>
            </div>
          )}
          {locked && (
            <div className="eta-row">
              <b>{eta != null ? `${eta} min` : "—"}</b>
              <span>{nav?.label ?? (preview ? "Stationary preview" : "No route")}</span>
            </div>
          )}
          {!locked && (
          <div className="report-bar" aria-label="Road reports">
            {DRIVE_REPORTS.map((kind) => (
              <button key={kind} type="button" title={`${REPORT_INFO[kind].title}. ${REPORT_INFO[kind].label}`} onClick={() => {
                send({ t: "do", action: "report", kind })
                speak(`${REPORT_INFO[kind].title}. ${REPORT_INFO[kind].label}. Marked.`, true)
              }}>
                <img alt="" src={asset(REPORT_INFO[kind].icon)} />
                <small>{REPORT_INFO[kind].label}</small>
              </button>
            ))}
          </div>
          )}
          {!locked && (
          <div className="voice-row">
            <button
              className={`voice ${hot ? "hot" : ""}`}
              aria-label="Hey Valhalla"
              onClick={() => { void pushTalk() }}
            >
              <small>Hey</small>
              <b>Valhalla</b>
            </button>
            {passenger && deviceDriving && (
              <Button variant="outline" onClick={() => { setPassenger(false); speak("Safe navigation. Keep your eyes on the road.", true) }}>Leave passenger mode</Button>
            )}
          </div>
          )}
          {locked && (
            <div className="voice-row">
              {deviceDriving && (
                <Button variant="secondary" onClick={() => setPassengerAsk(true)}>Passenger</Button>
              )}
              {preview && !deviceDriving && (
                <Button variant="outline" onClick={hold}>End preview</Button>
              )}
            </div>
          )}
          {!locked && (
            <>
            <Button onClick={() => setSheet({ kind: "report" })}>Mark the road</Button>
            <div className="dock">
              <button onClick={() => setSheet({ kind: "village" })}>Village</button>
              <button onClick={() => setSheet({ kind: "hall", id: you.id })}>Hall</button>
              <button onClick={() => setSheet({ kind: "warband" })}>Warband</button>
              <button onClick={() => setSheet({ kind: "roads" })}>Roads</button>
              <button onClick={() => setSheet({ kind: "saga" })}>Saga</button>
              <button onClick={() => setSheet({ kind: "shop" })}>Hoard</button>
            </div>
            </>
          )}
        </div>

        {!locked && nearest && haversine(pos, nearest) < 900 && townPeek && !sheet && !battle && (
          <TownArrival
            town={nearest}
            youId={you.id}
            holder={world.players.find((p) => p.id === nearest.ownerId)}
            onMap={() => setTownPeek(false)}
            onEnter={() => setSheet({ kind: "town", id: nearest.id })}
          />
        )}
        {!locked && sheet?.kind === "village" && (
          <VillageView you={you} pulse={built} onClose={() => setSheet(null)} onBuild={(part) => { setBuilt(part); send({ t: "do", action: "build", part }); window.setTimeout(() => setBuilt(null), 2800) }} />
        )}
        {!locked && sheet?.kind === "town" && town && (
          <TownPanel town={town} you={you} world={world} send={send} near={haversine(pos, town) < 1000} onClose={() => setSheet(null)} onStance={() => consider(town.ownerId && town.ownerId !== you.id ? { kind: "town", id: town.id, action: "attackTown" } : { kind: "town", id: town.id, action: "claim" })} />
        )}
        {!locked && sheet?.kind === "hall" && person && (
          <HallPanel person={person} you={you} world={world} send={send} onClose={() => setSheet(null)} onAttack={() => consider({ kind: "player", id: person.id, action: "attackPlayer" })} onLeave={person.id === you.id ? signOut : undefined} />
        )}
        {!locked && sheet?.kind === "warband" && <WarbandPanel you={you} send={send} onClose={() => setSheet(null)} />}
        {!locked && sheet?.kind === "shop" && <ShopPanel you={you} send={send} onClose={() => setSheet(null)} />}
        {!locked && sheet?.kind === "saga" && <SagaPanel world={world} you={you} send={send} onClose={() => setSheet(null)} />}
        {!locked && sheet?.kind === "roads" && (
          <RoadsPanel
            routeId={routeId}
            scale={scale}
            gps={gps}
            onClose={() => setSheet(null)}
            onRoute={(id) => { setRouteId(id); const road = driveRoutes.find((r) => r.id === id)!; const proj = projectRoute(road.coordinates, posRef.current.lat, posRef.current.lng); sim.current.distance = proj.along }}
            onScale={setScale}
            onGps={() => {
              setGps(true)
              sim.current.playing = false
              previewRef.current = false
              setPreview(false)
              speedRef.current = 0
              deviceRef.current = 0
              setSpeed(0)
              if (isNativeApp()) void import("@capacitor/geolocation").then(({ Geolocation }) => Geolocation.requestPermissions()).catch(() => {})
              speak("Listening for the real road. Navigation only, until you are parked or a passenger confirms.", true)
            }}
            onRide={() => { setGps(false); deviceRef.current = 0; setSpeed(0); ride() }}
            query={query}
            hits={hits}
            onQuery={setQuery}
            onSearch={() => { void fetch(apiUrl(`/api/geocode?q=${encodeURIComponent(query)}`)).then((r) => r.json()).then((rows) => setHits(rows as { name: string; lat: number; lng: number }[])) }}
            onPick={(hit) => { setSheet(null); void followNav(hit.name, hit.lat, hit.lng) }}
          />
        )}
        {!locked && sheet?.kind === "report" && !sheet.id && (
          <Sheet title="Mark the road" onClose={() => setSheet(null)}>
            <p className="fine">The warband name is the big line. The small line is what it really is. Other drivers can say still there, or not there.</p>
            <div className="grid-2">
              {REPORT_TYPES.map((kind) => (
                <Button key={kind} variant="outline" onClick={() => { send({ t: "do", action: "report", kind }); setSheet(null) }}>
                  <span className="mark-choice">
                    <img alt="" src={asset(REPORT_INFO[kind].icon)} />
                    <span><b>{REPORT_INFO[kind].title}</b><small>{REPORT_INFO[kind].label}</small></span>
                  </span>
                </Button>
              ))}
            </div>
          </Sheet>
        )}
        {!locked && sheet?.kind === "post" && post && (
          <Sheet title={post.title} onClose={() => setSheet(null)}>
            <img className="mark-hero" alt="" src={asset("marks/tavern.svg")} />
            <p>{post.brand}, {post.place}. Gas station.</p>
            <p className="fine">A trading post. Stop here, then restock. Twelve gold closes some wounds and fills the satchel.</p>
            <Button onClick={() => send({ t: "do", action: "restock" })}>Restock · 12 gold</Button>
          </Sheet>
        )}
        {!locked && sheet?.kind === "report" && sheet.id && (
          <Sheet title="A mark on the road" onClose={() => setSheet(null)}>
            {(() => {
              const mark = world.reports.find((r) => r.id === sheet.id)
              const info = mark ? REPORT_INFO[mark.type] : null
              return (
                <>
                  {info && <img className="mark-hero" alt="" src={asset(info.icon)} />}
                  <p>{info ? <><b>{info.title}.</b> {info.theme} <span className="fine">{info.label}.</span></> : "That mark has faded."} {mark ? `Marked by ${mark.reporterName}.` : ""}</p>
                </>
              )
            })()}
            <div className="row">
              <Button onClick={() => send({ t: "do", action: "confirm", reportId: sheet.id, still: true })}>Still there</Button>
              <Button variant="outline" onClick={() => send({ t: "do", action: "confirm", reportId: sheet.id, still: false })}>Not there</Button>
            </div>
          </Sheet>
        )}
      </div>

      {battle && !locked && (flatBattle ? (
        <Tabletop battle={battle} auto={locked} onClose={() => {
          const done = battle
          setBattle(undefined)
          playSting(done.win)
          const lead = you.warband[0]
          if (lead) void playVoice(lead, done.win ? "victory" : "defeat")
          if (done.gold > 0) playSfx("coins")
        }} />
      ) : (
        <Battle3D battle={battle} auto={locked} onFallback={() => setFlatBattle(true)} onClose={() => {
          const done = battle
          setBattle(undefined)
          playSting(done.win)
          const lead = you.warband[0]
          if (lead) void playVoice(lead, done.win ? "victory" : "defeat")
          if (done.gold > 0) playSfx("coins")
        }} />
      ))}

      <Dialog open={!!pending && !locked} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogTitle>How do you meet them?</DialogTitle>
          <DialogDescription>Choose how the warband meets them. This stays closed while the car is moving.</DialogDescription>
          <div className="grid-2" style={{ marginTop: 12 }}>
            <Button onClick={() => pending && launch(pending, "smash")}>Smash</Button>
            <Button variant="outline" onClick={() => pending && launch(pending, "guard")}>Guard</Button>
            <Button variant="outline" onClick={() => pending && launch(pending, "volley")}>Volley</Button>
            <Button variant="secondary" onClick={() => pending && launch(pending, "heal")}>Drink, then fight</Button>
          </div>
        </DialogContent>
      </Dialog>

      {passengerAsk && (
        <div className="safety-modal" role="dialog" aria-modal="true" aria-labelledby="safety-title">
          <div className="safety-modal-copy">
            <p className="eyebrow">Safety</p>
            <h2 id="safety-title">Do not play while driving.</h2>
            <p>Are you a passenger? Keep your eyes on the road if you are driving. Battles and quests stay locked until the car is stopped.</p>
          </div>
          <Button size="lg" onClick={() => { setPassenger(true); setPassengerAsk(false); speak("Passenger confirmed. If you are driving, do not play.", true) }}>I am a Passenger</Button>
          <Button size="lg" variant="outline" onClick={() => { setPassenger(false); setPassengerAsk(false) }}>Stay in Safe Navigation Mode</Button>
        </div>
      )}
    </main>
  )
}

function approachingReport(
  here: { lat: number; lng: number; heading: number },
  report: { lat: number; lng: number },
  plan: NavPlan | null,
  proj: { along: number } | null,
) {
  if (plan && proj) {
    const mark = projectRoute(plan.coords, report.lat, report.lng)
    const ahead = mark.along - proj.along
    return mark.off <= 70 && ahead >= 40 && ahead <= 900
  }
  const dist = haversine(here, report)
  if (dist > 900 || dist < 40) return false
  const face = bearingFrom(here, report)
  let delta = Math.abs(face - here.heading) % 360
  if (delta > 180) delta = 360 - delta
  return delta <= 70
}

function townOnRoute(
  pos: { lat: number; lng: number },
  nav: NavPlan | null,
  towns: PublicTown[],
  speed: number,
) {
  if (speed < 8) return null
  let best: { name: string; kind: string; ahead: number } | null = null
  const along = nav ? projectRoute(nav.coords, pos.lat, pos.lng) : null
  for (const town of towns) {
    if (!town.ownerId) continue
    let ahead = haversine(pos, town)
    if (nav && along) {
      const mark = projectRoute(nav.coords, town.lat, town.lng)
      if (mark.off > 400) continue
      ahead = mark.along - along.along
    }
    if (ahead < 40 || ahead > 700) continue
    const kind = town.ownerFaction === "grog" ? "Grog camp" : "Village"
    if (!best || ahead < best.ahead) best = { name: town.name, kind, ahead }
  }
  return best
}

function nearestTown(pos: { lat: number; lng: number }, towns: PublicTown[]) {
  return [...towns].sort((a, b) => haversine(pos, a) - haversine(pos, b))[0]
}

function nextAhead(coords: [number, number][], distance: number, dir: 1 | -1, towns: PublicTown[]) {
  let best: { town: PublicTown; ahead: number } | null = null
  for (const town of towns) {
    const proj = projectRoute(coords, town.lat, town.lng)
    if (proj.off > 1600) continue
    const ahead = dir === 1 ? proj.along - distance : distance - proj.along
    if (ahead < 200) continue
    if (!best || ahead < best.ahead) best = { town, ahead }
  }
  return best
}

function TownArrival({
  town, youId, holder, onMap, onEnter,
}: {
  town: PublicTown
  youId: string
  holder?: PublicPlayer
  onMap: () => void
  onEnter: () => void
}) {
  const faction = town.ownerFaction ?? town.guardianFaction ?? "viking"
  const held = !!town.ownerId && town.ownerId !== youId
  return (
    <section className="town-arrival" aria-label={`${town.name} town`}>
      <header>
        <div>
          <p className="eyebrow">{town.kind}</p>
          <h2>{town.name}</h2>
          <p className="fine">{town.ownerId === youId ? "Yours." : town.ownerName ? `${town.ownerName} holds it.` : "Unclaimed."} {town.guardianName && town.guardianFree ? `${town.guardianName} can be recruited.` : ""}</p>
        </div>
        <Button variant="outline" size="sm" onClick={onMap}>Back to the map</Button>
      </header>
      <TownScene look={{
        name: town.name,
        faction,
        shore: town.shore,
        levels: {
          hall: holder?.hall ?? 1,
          forge: holder?.forge ?? 0,
          walls: holder?.walls ?? (town.kind === "town" || town.kind === "city" ? 1 : 0),
          dock: holder?.dock ?? (town.shore ? 1 : 0),
          yard: Math.max(0, (holder?.hall ?? 1) - 1),
          shrine: 1,
        },
        walkers: walkersFor(faction),
        pulse: null,
        gold: holder?.gold ?? 0,
        level: Math.max(1, holder?.hall ?? 1),
        quest: held ? `Take ${town.name}` : town.ownerId === youId ? `Hold ${town.name}` : `Claim ${town.name}`,
      }} />
      <div className="village-actions">
        <Button onClick={onEnter}>{held ? "Besiege" : town.ownerId === youId ? "Enter" : "Claim"}</Button>
      </div>
    </section>
  )
}

function resolveAttack(target: string | undefined, here: { lat: number; lng: number }, towns: PublicTown[], players: PublicPlayer[], self: string) {
  if (target) {
    const town = matchName(target, towns)
    if (town) return { kind: "town" as const, id: town.id, owner: town.ownerId }
    const rival = matchName(target, players.filter((p) => p.id !== self))
    if (rival) return { kind: "player" as const, id: rival.id, owner: rival.id }
  }
  const town = nearestTown(here, towns)
  if (town && haversine(here, town) < 1300) return { kind: "town" as const, id: town.id, owner: town.ownerId }
  const halls = players.filter((p) => p.id !== self).map((p) => ({ p, dist: haversine(here, { lat: p.homeLat, lng: p.homeLng }) })).sort((a, b) => a.dist - b.dist)
  if (halls[0] && halls[0].dist < 1300) return { kind: "player" as const, id: halls[0].p.id, owner: halls[0].p.id }
  return null
}

function bearingFrom(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const y = Math.sin(((b.lng - a.lng) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180)
  const x = Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) - Math.sin((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.cos(((b.lng - a.lng) * Math.PI) / 180)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}
